import type { ActionReplayContext, Game, GameAction, ReplayEdit } from '@tabletop/common'
import { HarnessReplayLists } from '../../harness/harnessReplayLists.js'
import type { RemoteApiService } from '../../services/remoteApiService.js'
import { NoteHost, NoteRemote, hostedSession } from './noteHost.fixture.js'

// A host that keeps each Player's Redo and Replay lists by the rules the backend applies.
export class ReplayNoteHost extends NoteHost {
    readonly lists: HarnessReplayLists = new HarnessReplayLists()

    submit(action: GameAction, context?: ActionReplayContext): GameAction[] {
        const processed = this.apply(action)
        this.lists.afterAction(processed, { actionCount: this.state.actionCount }, context)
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
        this.lists.afterUndo({
            undone,
            reappliedIds: new Set(this.actions.map((action) => action.id)),
            machineStates,
            firstRemovedIndex: position,
            postUndoIndex: this.state.actionCount
        })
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
        return { ...(await super.getGame()), hostReplay: this.replayHost.lists.load(this.playerId) }
    }

    async checkSync(gameId: string, checksum: number, index: number, replayRevision?: number) {
        return {
            ...(await super.checkSync(gameId, checksum, index)),
            ...(replayRevision === undefined
                ? {}
                : this.replayHost.lists.updateSince(this.playerId, replayRevision))
        }
    }

    async applyAction(
        _game: Game,
        action: GameAction,
        replayContext?: ActionReplayContext
    ): ReturnType<RemoteApiService['applyAction']> {
        const revision = this.replayHost.lists.revisionOf(this.playerId)
        const processed = this.replayHost.submit(structuredClone(action), replayContext)
        return {
            game: structuredClone(this.replayHost.game),
            actions: structuredClone(processed),
            ...this.replayHost.lists.updateSince(this.playerId, revision)
        }
    }

    protected revert(actionId: string): void {
        this.replayHost.revert(actionId)
    }

    async undoAction(game: Game, actionId: string): ReturnType<RemoteApiService['undoAction']> {
        const revision = this.replayHost.lists.revisionOf(this.playerId)
        return {
            ...(await super.undoAction(game, actionId)),
            ...this.replayHost.lists.updateSince(this.playerId, revision)
        }
    }

    async editReplay(_gameId: string, expectedRevision: number, edit: ReplayEdit) {
        return this.replayHost.lists.edit(this.playerId, expectedRevision, edit)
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
            hostReplay: host.lists.load(playerId)
        })
    }
}
