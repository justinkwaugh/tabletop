import { SvelteMap } from 'svelte/reactivity'
import { toast } from 'svelte-sonner'
import {
    assert,
    compactReplay,
    editReplay,
    mergeReplayOnUndo,
    undoneRedoRun,
    undoneReplayEntries,
    type ActionReplayContext,
    type GameAction,
    type GameState,
    type HydratedGameState,
    type PlayerReplay,
    type PlayerReplayEntry,
    type PlayerReplayUpdate,
    type ReplayEdit,
    type ReplayUndoMode
} from '@tabletop/common'
import type { HostReplayLoad } from '$lib/network/tabletopApi.svelte.js'
import type { RemoteApiService } from '$lib/services/remoteApiService.js'
import type { GameContext } from './gameContext.svelte.js'
import {
    historyIndexAt,
    replayAfterHistoryChange,
    replayHistoryChange,
    replayUpdateRevision,
    settledHistory,
    type OwnSubmission,
    type SettledHistory
} from './gameRedo.js'

type HostKeptLists = { revision: number; replay?: PlayerReplay }

type SessionKeptLists = { replay: PlayerReplay; settled: SettledHistory }

export type ReplayListsSession<T extends GameState, U extends HydratedGameState<T> & T> = {
    api: Pick<RemoteApiService, 'editReplay' | 'supportsHostReplay'>
    hostedContext(): GameContext<T, U>
    playsHosted(): boolean
    playsEverySeat(): boolean
    isDisposed(): boolean
}

export type ReplaySubmission = {
    hostContext: ActionReplayContext | undefined
    failed(): void
}

export type ReplayUndo<T extends GameState, U extends HydratedGameState<T> & T> = {
    landed(target: GameAction, before: GameContext<T, U>): void
    failed(): void
}

/**
 * A Player's Redo and Replay lists. The host keeps them for a seat in a hosted game whose title
 * adopted them (docs/host-side-replay.md); every other list (hotseat, a local game, an Exploration)
 * is kept here by the same rules.
 */
export class ReplayLists<T extends GameState, U extends HydratedGameState<T> & T> {
    private hostKept = $state.raw<HostKeptLists>()
    private pendingEdits = $state.raw<readonly ReplayEdit[]>([])
    private lastEdit: Promise<number | undefined> = Promise.resolve(undefined)
    private readonly sessionKept = new SvelteMap<string, SessionKeptLists>()
    private readonly submissions = new Map<string, OwnSubmission>()

    constructor(private readonly session: ReplayListsSession<T, U>) {}

    get hostRevision(): number | undefined {
        return this.hostKept?.revision
    }

    keptByHost(context: GameContext<T, U>): boolean {
        return this.hostKept !== undefined && context === this.session.hostedContext()
    }

    listsOf(context: GameContext<T, U>): PlayerReplay | undefined {
        if (!this.keptByHost(context)) return this.sessionKept.get(context.game.id)?.replay
        return this.pendingEdits.reduce<PlayerReplay | undefined>(
            (replay, edit) => replay && editReplay(replay, edit),
            this.hostKept?.replay
        )
    }

    acceptLoad({ revision, state }: HostReplayLoad) {
        const hosted = this.session.hostedContext()
        if (this.session.api.supportsHostReplay !== true || !this.session.playsHosted()) return
        const held = this.hostKept
        if (held && revision <= held.revision) return
        if (!held) this.keep(hosted, undefined)
        this.hold(revision, state && compactReplay(state))
    }

    /** An edit the host refused is answered with the lists as they stand, at the revision held. */
    acceptUpdate(update: PlayerReplayUpdate | undefined, answersRefusedEdit = false) {
        const held = this.hostKept
        if (!update || !held) return
        const revision = replayUpdateRevision(update)
        if (answersRefusedEdit ? revision < held.revision : revision <= held.revision) return
        this.hold(revision, update.kind === 'replace' ? compactReplay(update.state) : undefined)
    }

    edit(context: GameContext<T, U>, edit: ReplayEdit) {
        const replay = this.listsOf(context)
        if (!replay || (edit.kind === 'clear' && !replay.replay)) return
        if (!this.keptByHost(context)) {
            this.keep(context, editReplay(replay, edit))
            return
        }
        const shownRevision = this.pendingEdits.length === 0 ? this.hostKept?.revision : undefined
        this.pendingEdits = [...this.pendingEdits, edit]
        this.lastEdit = this.lastEdit.then((leftRevision) =>
            this.sendEdit(context.game.id, edit, shownRevision ?? leftRevision)
        )
    }

    /** A list that ended stays ended, even if the Action that ended it is later undone. */
    settle(context: GameContext<T, U>) {
        if (this.keptByHost(context)) return
        const kept = this.sessionKept.get(context.game.id)
        if (!kept) return
        if (context.state.result !== undefined) {
            this.keep(context, undefined)
            return
        }
        const change = replayHistoryChange(kept.settled, context.actions)
        if (!change) return
        const settled = replayAfterHistoryChange(kept.replay, change, (actionId) =>
            this.submissions.get(actionId)
        )
        for (const [first] of change.batches) this.submissions.delete(first.id)
        this.keep(context, settled)
    }

    submitting(
        context: GameContext<T, U>,
        actionId: string,
        replayContext: ActionReplayContext | undefined
    ): ReplaySubmission {
        if (this.keptByHost(context)) return { hostContext: replayContext, failed: () => {} }
        const gameId = context.game.id
        const prior = this.sessionKept.get(gameId)
        if (prior) this.submissions.set(actionId, { context: replayContext })
        return {
            hostContext: undefined,
            failed: () => {
                if (prior) this.sessionKept.set(gameId, prior)
                else this.sessionKept.delete(gameId)
                this.submissions.delete(actionId)
            }
        }
    }

    /** Lists kept here wait out the session's own Undo, which chains onto them when it lands. */
    undoing(context: GameContext<T, U>): ReplayUndo<T, U> {
        if (this.keptByHost(context)) return { landed: () => {}, failed: () => {} }
        this.settle(context)
        const earlier = this.sessionKept.get(context.game.id)?.replay
        this.keep(context, undefined)
        this.submissions.clear()
        return {
            landed: (target, before) =>
                this.keep(context, this.afterUndo(target, before, context, earlier)),
            failed: () => this.keep(context, earlier)
        }
    }

    private hold(revision: number, replay: PlayerReplay | undefined) {
        this.hostKept = replay ? { revision, replay } : { revision }
    }

    private keep(context: GameContext<T, U>, replay: PlayerReplay | undefined) {
        const gameId = context.game.id
        if (!replay) {
            this.sessionKept.delete(gameId)
            return
        }
        this.sessionKept.set(gameId, {
            replay,
            settled: settledHistory(context.actions, context.state.actionCount)
        })
    }

    /**
     * Sends an edit against the revision of the list it was made on, and resolves to the revision
     * it left, or to nothing when it did not apply, which drops the edits queued behind it.
     */
    private async sendEdit(
        gameId: string,
        edit: ReplayEdit,
        expectedRevision: number | undefined
    ): Promise<number | undefined> {
        try {
            if (expectedRevision === undefined || this.session.isDisposed()) return undefined
            const result = await this.session.api.editReplay(gameId, expectedRevision, edit)
            this.acceptUpdate(result.replayUpdate, result.conflict)
            return result.conflict ? undefined : replayUpdateRevision(result.replayUpdate)
        } catch (error) {
            console.error('Unable to change the Replay list:', error)
            if (!this.session.isDisposed()) toast.error('Unable to change your Replay list')
            return undefined
        } finally {
            this.pendingEdits = this.pendingEdits.filter((pending) => pending !== edit)
        }
    }

    private afterUndo(
        target: GameAction,
        before: GameContext<T, U>,
        after: GameContext<T, U>,
        earlier: PlayerReplay | undefined
    ): PlayerReplay | undefined {
        const position = before.actions.findIndex((action) => action.id === target.id)
        assert(position >= 0, 'Undo target is not in Action History')
        const { followedByEarlierRedo, ...captured } = this.captured(
            target,
            before.actions.slice(position),
            {
                reappliedIds: new Set(after.actions.map((action) => action.id)),
                machineStates: this.machineStatesBefore(before, position)
            }
        )
        const chained = followedByEarlierRedo ? earlier : compactReplay({ replay: earlier?.replay })
        return mergeReplayOnUndo(chained, {
            ...captured,
            firstRemovedIndex: historyIndexAt(before.actions, position),
            postUndoIndex: after.state.actionCount
        })
    }

    private captured(
        target: GameAction,
        undoneActions: readonly GameAction[],
        undoResult: {
            reappliedIds: ReadonlySet<string>
            machineStates: ReadonlyMap<string, string>
        }
    ): {
        mode: ReplayUndoMode
        newlyUndone: readonly PlayerReplayEntry[]
        followedByEarlierRedo: boolean
    } {
        if (this.session.playsEverySeat()) {
            const run = undoneRedoRun({ undone: undoneActions, ...undoResult })
            return { mode: 'redo', newlyUndone: run.entries, followedByEarlierRedo: !run.cutShort }
        }
        const capture = undoneReplayEntries({ kind: 'undo', undone: undoneActions, ...undoResult })
        return {
            mode: capture.mode,
            newlyUndone:
                target.playerId === undefined
                    ? []
                    : (capture.entriesByPlayer.get(target.playerId) ?? []),
            followedByEarlierRedo: true
        }
    }

    private machineStatesBefore(
        context: GameContext<T, U>,
        position: number
    ): ReadonlyMap<string, string> {
        const states = new Map<string, string>()
        let current = structuredClone(context.state)
        for (let index = context.actions.length - 1; index >= position; index--) {
            const action = context.actions[index]
            if (action.undoPatch === undefined) break
            try {
                current = context.engine.undoProcessedAction({ action, state: current })
            } catch {
                break
            }
            states.set(action.id, current.machineState)
        }
        return states
    }
}
