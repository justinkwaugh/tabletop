import {
    ActionSource,
    GameStorage,
    GameSyncStatus,
    Role,
    UserStatus,
    calculateActionChecksum,
    isStandingDeclaration,
    replaceSupersededAction,
    type Game,
    type GameAction
} from '@tabletop/common'
import {
    createNoteGame,
    noteGameRuntime,
    type NoteGameState
} from '@tabletop/common/test-fixtures/note-game'
import { HarnessAuthorizationService } from '../../harness/harnessAuthorizationService.svelte.js'
import { DummyRemoteApiService } from '../../harness/dummyRemoteApiService.js'
import { openNoteSession } from './noteGameSession.fixture.js'
import type { RemoteApiService } from '../../services/remoteApiService.js'

// The host's side of a submission: like the backend, a replacement reverses history back through
// the declaration it names, redoes what followed and is then appended (ADR 0008).
export class NoteHost {
    readonly engine: ReturnType<typeof createNoteGame>['engine'] = createNoteGame().engine
    game: Game
    state: NoteGameState
    actions: GameAction[] = []

    constructor() {
        const { game, state } = createNoteGame()
        this.game = { ...game, storage: GameStorage.Remote }
        this.state = state
    }

    apply(action: GameAction): GameAction[] {
        if (action.supersedesActionId !== undefined) {
            const position = this.actions.findIndex((a) => a.id === action.supersedesActionId)
            const outcome = replaceSupersededAction({
                engine: this.engine,
                apiActions: noteGameRuntime.apiActions,
                game: this.game,
                state: this.state,
                window: this.actions.slice(position),
                replacement: action
            })
            if (outcome.kind !== 'replace') throw Error(outcome.reason)
            this.actions = [...this.actions.slice(0, position), ...outcome.redone]
            this.state = outcome.state
        }
        const result = this.engine.executeCanonicalAction({
            game: this.game,
            state: this.state,
            action: { ...action, index: this.state.actionCount }
        })
        this.state = result.updatedState
        this.actions.push(...result.processedActions)
        this.game = { ...this.game, activePlayerIds: [...this.state.activePlayerIds] }
        return result.processedActions
    }

    // Like the backend, Undo reapplies the declarations that were only standing after its target.
    undo(actionId: string): void {
        const position = this.actions.findIndex((action) => action.id === actionId)
        const undone = this.actions.slice(position)
        for (const action of undone.toReversed()) {
            this.state = this.engine.undoProcessedAction({ action, state: this.state })
        }
        this.actions = this.actions.slice(0, position)
        for (const [index, action] of undone.entries()) {
            if (index === 0 || !isStandingDeclaration(undone, index)) continue
            const declaration = structuredClone(action)
            delete declaration.undoPatch
            this.apply(declaration)
        }
        this.game = { ...this.game, activePlayerIds: [...this.state.activePlayerIds] }
    }
}

export class NoteRemote extends DummyRemoteApiService {
    constructor(private readonly host: NoteHost) {
        super()
    }
    async getGame(): ReturnType<RemoteApiService['getGame']> {
        return {
            game: { ...structuredClone(this.host.game), state: structuredClone(this.host.state) },
            actions: structuredClone(this.host.actions)
        }
    }
    async checkSync(_gameId: string, checksum: number, index: number) {
        const later = this.host.actions.slice(index + 1)
        const inSync = calculateActionChecksum(checksum, later) === this.host.state.actionChecksum
        return {
            status: inSync ? GameSyncStatus.InSync : GameSyncStatus.OutOfSync,
            checksum: this.host.state.actionChecksum,
            actions: structuredClone(
                inSync ? later : this.host.actions.slice(Math.max(index - 10, 0))
            )
        }
    }
    async applyAction(
        _game: Game,
        action: GameAction
    ): ReturnType<RemoteApiService['applyAction']> {
        const processed = this.host.apply(structuredClone(action))
        return { game: structuredClone(this.host.game), actions: structuredClone(processed) }
    }
    protected revert(actionId: string): void {
        this.host.undo(actionId)
    }
    async undoAction(_game: Game, actionId: string): ReturnType<RemoteApiService['undoAction']> {
        this.revert(actionId)
        const actionReplay = { startIndex: 0, actions: structuredClone(this.host.actions) }
        return {
            game: structuredClone(this.host.game),
            actionReplay,
            canonicalReplay: {
                ...actionReplay,
                userActions: actionReplay.actions.filter(
                    (action) => action.source === ActionSource.User
                )
            },
            checksum: this.host.state.actionChecksum
        }
    }
}

class Authorization extends HarnessAuthorizationService {
    constructor(
        private readonly userId: string,
        admin: boolean
    ) {
        super()
        this.isAdmin = admin
        this.adminCapabilitiesEnabled = admin
    }
    getSessionUser() {
        return {
            id: this.userId,
            roles: this.isAdmin ? [Role.User, Role.Admin] : [Role.User],
            status: UserStatus.Active,
            externalIds: []
        }
    }
}

// An Administrator acting in a game they do not play acts for its single active Player.
export function hostedSession(
    host: NoteHost,
    viewer: { playerId: string } | 'admin',
    sessionClass?: Parameters<typeof openNoteSession>[0]['sessionClass'],
    remote: Pick<Parameters<typeof openNoteSession>[0], 'api' | 'hostReplay'> = {}
) {
    return openNoteSession({
        game: host.game,
        state: host.state,
        actions: host.actions,
        api: new NoteRemote(host),
        ...remote,
        authorization:
            viewer === 'admin'
                ? new Authorization('admin', true)
                : new Authorization(viewer.playerId, false),
        sessionClass
    })
}
