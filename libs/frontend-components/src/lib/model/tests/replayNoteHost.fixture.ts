import {
    applyReplayActionEffect,
    editReplay,
    mergeReplayOnUndo,
    replayActionEffect,
    replayHolding,
    undoneReplayEntries,
    type ActionReplayContext,
    type Game,
    type GameAction,
    type PlayerReplay,
    type PlayerReplayUpdate,
    type ReplayEdit,
    type ReplayEditResult
} from '@tabletop/common'
import type { HostReplayLoad } from '../../network/tabletopApi.svelte.js'
import type { RemoteApiService } from '../../services/remoteApiService.js'
import { NoteHost, NoteRemote, hostedSession } from './noteHost.fixture.js'

// A host that keeps each Player's Redo and Replay lists by the rules the backend applies.
export class ReplayNoteHost extends NoteHost {
    private epoch = 0
    private readonly held = new Map<string, { revision: number; replay: PlayerReplay }>()

    replayOf(playerId: string): PlayerReplay | undefined {
        return this.held.get(playerId)?.replay
    }

    revisionOf(playerId: string): number {
        return this.held.get(playerId)?.revision ?? this.epoch
    }

    replayLoad(playerId: string): HostReplayLoad {
        const held = this.held.get(playerId)
        return {
            revision: this.revisionOf(playerId),
            ...(held ? { state: { ...held.replay, playerId, revision: held.revision } } : {})
        }
    }

    replayUpdateSince(playerId: string, revision: number): PlayerReplayUpdate | undefined {
        return this.revisionOf(playerId) > revision ? this.replayUpdate(playerId) : undefined
    }

    replayUpdate(playerId: string): PlayerReplayUpdate {
        const held = this.held.get(playerId)
        return held
            ? { kind: 'replace', state: { ...held.replay, playerId, revision: held.revision } }
            : { kind: 'cleared', playerId, revision: this.epoch }
    }

    submit(action: GameAction, context?: ActionReplayContext): GameAction[] {
        const processed = this.apply(action)
        this.change(
            [...this.held.keys()],
            (playerId, replay) =>
                replay &&
                applyReplayActionEffect(
                    replay,
                    replayActionEffect(replayHolding(replay), {
                        playerId,
                        actions: processed,
                        context: playerId === action.playerId ? context : undefined
                    }),
                    { actionCount: this.state.actionCount }
                )
        )
        return processed
    }

    revert(actionId: string): void {
        const position = this.actions.findIndex((action) => action.id === actionId)
        const undone = this.actions.slice(position)
        const machineStates = new Map<string, string>()
        let state = this.state
        for (const action of undone.toReversed()) {
            state = this.engine.undoProcessedAction({ action, state })
            machineStates.set(action.id, state.machineState)
        }
        this.undo(actionId)
        const capture = undoneReplayEntries({
            kind: 'undo',
            undone,
            reappliedIds: new Set(this.actions.map((action) => action.id)),
            machineStates
        })
        this.change([...this.held.keys(), ...capture.entriesByPlayer.keys()], (playerId, replay) =>
            mergeReplayOnUndo(replay, {
                mode: capture.mode,
                newlyUndone: capture.entriesByPlayer.get(playerId) ?? [],
                firstRemovedIndex: position,
                postUndoIndex: this.state.actionCount
            })
        )
    }

    edit(playerId: string, expectedRevision: number, edit: ReplayEdit): ReplayEditResult {
        if (this.held.get(playerId)?.revision !== expectedRevision) {
            return { replayUpdate: this.replayUpdate(playerId), conflict: true }
        }
        this.change([playerId], (_playerId, replay) => replay && editReplay(replay, edit))
        return { replayUpdate: this.replayUpdate(playerId), conflict: false }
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

export class ReplayNoteRemote extends NoteRemote {
    readonly supportsHostReplay: boolean = true

    constructor(
        private readonly replayHost: ReplayNoteHost,
        private readonly playerId: string
    ) {
        super(replayHost)
    }

    async getGame(): ReturnType<RemoteApiService['getGame']> {
        return { ...(await super.getGame()), hostReplay: this.replayHost.replayLoad(this.playerId) }
    }

    async checkSync(gameId: string, checksum: number, index: number, replayRevision?: number) {
        const replayUpdate =
            replayRevision === undefined
                ? undefined
                : this.replayHost.replayUpdateSince(this.playerId, replayRevision)
        return {
            ...(await super.checkSync(gameId, checksum, index)),
            ...(replayUpdate ? { replayUpdate: structuredClone(replayUpdate) } : {})
        }
    }

    async applyAction(
        _game: Game,
        action: GameAction,
        replayContext?: ActionReplayContext
    ): ReturnType<RemoteApiService['applyAction']> {
        const revision = this.replayHost.revisionOf(this.playerId)
        const processed = this.replayHost.submit(structuredClone(action), replayContext)
        return {
            game: structuredClone(this.replayHost.game),
            actions: structuredClone(processed),
            ...this.updateSince(revision)
        }
    }

    protected revert(actionId: string): void {
        this.replayHost.revert(actionId)
    }

    async undoAction(game: Game, actionId: string): ReturnType<RemoteApiService['undoAction']> {
        const revision = this.replayHost.revisionOf(this.playerId)
        return { ...(await super.undoAction(game, actionId)), ...this.updateSince(revision) }
    }

    async editReplay(_gameId: string, expectedRevision: number, edit: ReplayEdit) {
        return structuredClone(this.replayHost.edit(this.playerId, expectedRevision, edit))
    }

    private updateSince(revision: number): { replayUpdate?: PlayerReplayUpdate } {
        const replayUpdate = this.replayHost.replayUpdateSince(this.playerId, revision)
        return replayUpdate ? { replayUpdate: structuredClone(replayUpdate) } : {}
    }
}

export function replayHostedSession(
    host: ReplayNoteHost,
    playerId: string,
    remote = new ReplayNoteRemote(host, playerId)
) {
    return {
        remote,
        ...hostedSession(host, { playerId }, undefined, {
            api: remote,
            hostReplay: host.replayLoad(playerId)
        })
    }
}
