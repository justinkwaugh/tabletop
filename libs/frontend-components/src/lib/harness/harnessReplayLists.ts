import {
    applyReplayActionEffect,
    editReplay,
    mergeReplayOnUndo,
    replayActionEffect,
    replayHolding,
    undoneReplayEntries,
    type ActionReplayContext,
    type GameAction,
    type PlayerReplay,
    type PlayerReplayUpdate,
    type ReplayEdit,
    type ReplayEditResult
} from '@tabletop/common'
import type { HostReplayLoad } from '$lib/network/tabletopApi.svelte.js'

export class HarnessReplayLists {
    private epoch = 0
    private readonly held = new Map<string, { revision: number; replay: PlayerReplay }>()

    replayOf(playerId: string): PlayerReplay | undefined {
        return this.held.get(playerId)?.replay
    }

    revisionOf(playerId: string): number {
        return this.held.get(playerId)?.revision ?? this.epoch
    }

    load(playerId: string): HostReplayLoad {
        const held = this.held.get(playerId)
        return {
            revision: this.revisionOf(playerId),
            ...(held ? { state: { ...held.replay, playerId, revision: held.revision } } : {})
        }
    }

    update(playerId: string): PlayerReplayUpdate {
        const held = this.held.get(playerId)
        return structuredClone<PlayerReplayUpdate>(
            held
                ? { kind: 'replace', state: { ...held.replay, playerId, revision: held.revision } }
                : { kind: 'cleared', playerId, revision: this.epoch }
        )
    }

    updateSince(playerId: string, revision: number): { replayUpdate?: PlayerReplayUpdate } {
        return this.revisionOf(playerId) > revision ? { replayUpdate: this.update(playerId) } : {}
    }

    afterAction(
        processed: readonly GameAction[],
        after: { actionCount: number },
        context?: ActionReplayContext,
        midTurnStepIds?: ReadonlySet<string>
    ) {
        const actingId = processed.at(0)?.playerId
        this.change([...this.held.keys()], (playerId, replay) => {
            const own = playerId === actingId ? context : undefined
            const effect = { playerId, actions: processed, context: own, midTurnStepIds }
            return (
                replay &&
                applyReplayActionEffect(
                    replay,
                    replayActionEffect(replayHolding(replay), effect),
                    after
                )
            )
        })
    }

    afterUndo({
        undone,
        firstRemovedIndex,
        postUndoIndex,
        ...captured
    }: Omit<Parameters<typeof undoneReplayEntries>[0], 'kind'> & {
        firstRemovedIndex: number
        postUndoIndex: number
    }) {
        const capture = undoneReplayEntries({ kind: 'undo', undone, ...captured })
        const takenBack = { undone, reappliedIds: captured.reappliedIds }
        this.change([...this.held.keys(), ...capture.entriesByPlayer.keys()], (playerId, replay) =>
            mergeReplayOnUndo(replay, {
                mode: capture.mode,
                newlyUndone: capture.entriesByPlayer.get(playerId) ?? [],
                firstRemovedIndex,
                postUndoIndex,
                takenBack
            })
        )
    }

    edit(playerId: string, expectedRevision: number, edit: ReplayEdit): ReplayEditResult {
        if (this.held.get(playerId)?.revision !== expectedRevision) {
            return { replayUpdate: this.update(playerId), conflict: true }
        }
        this.change([playerId], (_playerId, replay) => replay && editReplay(replay, edit))
        return { replayUpdate: this.update(playerId), conflict: false }
    }

    private change(
        playerIds: readonly string[],
        next: (playerId: string, replay: PlayerReplay | undefined) => PlayerReplay | undefined
    ) {
        const revision = this.epoch + 1
        for (const playerId of new Set(playerIds)) {
            const held = this.held.get(playerId)?.replay
            const replay = next(playerId, held)
            if (JSON.stringify(replay) === JSON.stringify(held)) continue
            this.epoch = revision
            if (replay) this.held.set(playerId, { revision, replay })
            else this.held.delete(playerId)
        }
    }
}
