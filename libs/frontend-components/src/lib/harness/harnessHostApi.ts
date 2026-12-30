import { nanoid } from 'nanoid'
import {
    ActionSource,
    GameNotificationAction,
    nextPlanMove,
    NotificationCategory,
    PlanningRole,
    playPlans,
    ReplayNotificationAction,
    startedPlans,
    withoutHostPlanning,
    canOutliveUndo,
    isOtherPlayersGroupAction,
    isSameSimultaneousGroup,
    isUndoTargetAt,
    assert,
    assertExists,
    GameEngine,
    GameStatus,
    GameSyncStatus,
    omitGameState,
    Visibility,
    type ActionCascadeResult,
    type ActionReplayContext,
    type Game,
    type GameAction,
    type GameRuntime,
    type GameState,
    type Notification,
    type PlanEdit,
    type PlayerPlan,
    type ReplayEdit
} from '@tabletop/common'
import type { GetGameOptions, UndoExtent } from '$lib/network/tabletopApi.svelte.js'
import type { GameService } from '$lib/services/gameService.js'
import { NotificationChannel, NotificationEventType } from '$lib/services/notificationService.js'
import type { DummyNotificationService } from './dummyNotificationService.js'
import { DummyRemoteApiService } from './dummyRemoteApiService.js'
import type { HarnessPlans } from './harnessPlans.js'
import type { HarnessReplayLists } from './harnessReplayLists.js'

type StoredGame = { game: Game; state: GameState; actions: GameAction[] }

export type HarnessHost = {
    readonly gameService: Pick<GameService, 'loadGame' | 'saveGameLocally'>
    readonly notificationService: Pick<DummyNotificationService, 'emit'>
    readonly lists: HarnessReplayLists
    readonly plans: HarnessPlans
}

export class HarnessHostApi extends DummyRemoteApiService {
    override readonly supportsHostReplay: boolean = true
    override readonly supportsPlanning: boolean = true
    override readonly supportsKeepingOnUndo: boolean = true
    private readonly engine: GameEngine
    private hostView = false
    private lastWork: Promise<unknown> = Promise.resolve()

    constructor(
        private readonly host: HarnessHost,
        private readonly runtime: GameRuntime,
        private readonly perspective: Visibility.Perspective
    ) {
        super()
        assertExists(runtime.visibility, 'Protected mode requires a visibility definition')
        this.engine = new GameEngine(runtime)
    }

    async getGame(gameId: string, options?: GetGameOptions) {
        const { game, state, actions } = await this.load(gameId)
        this.hostView = options?.hostView === true
        if (this.hostView) return { game: { ...game, state }, actions }
        const history = this.projectHistory(game, state, actions)
        const { seat } = this
        return {
            game: { ...game, state: history.currentState },
            actions: [...history.actions],
            ...(seat === undefined ? {} : { hostReplay: this.host.lists.load(seat) }),
            ...this.ownPlan(state)
        }
    }

    async applyAction(
        clientGame: Game,
        action: GameAction,
        replayContext?: ActionReplayContext,
        plan?: readonly GameAction[]
    ) {
        return this.inTurn(async () => {
            const { seat } = this
            const { lists } = this.host
            const revision = seat === undefined ? 0 : lists.revisionOf(seat)
            const stored = await this.load(clientGame.id)
            const applied = await this.applySubmitted(stored, action, replayContext)
            const started = this.startPlans({ actions: [action], plan })
            await this.settlePlans(clientGame.id)
            return {
                ...applied,
                ...started,
                ...(seat === undefined ? {} : lists.updateSince(seat, revision))
            }
        })
    }

    private startPlans(changes: Parameters<typeof startedPlans>[1]): { plan?: PlayerPlan } {
        const { planning } = this.runtime
        if (!planning) return {}
        const written = [...startedPlans(planning, changes)].map(([playerId, steps]) =>
            this.host.plans.write(playerId, steps)
        )
        const own = written.find(({ playerId }) => playerId === this.seat)
        return own ? { plan: own } : {}
    }

    private ownPlan(state: GameState): { plan?: PlayerPlan } {
        const { seat } = this
        if (seat === undefined || !this.runtime.planning?.standing(state, seat)) return {}
        return { plan: this.host.plans.of(seat) }
    }

    private async applySubmitted(
        stored: StoredGame,
        action: GameAction,
        replayContext: ActionReplayContext | undefined
    ) {
        const { game, state, actions } = stored
        assert(action.gameId === game.id, 'Action belongs to another game')
        assert(action.source === ActionSource.User, 'Only player actions may be submitted')
        assert(action.index === state.actionCount, 'Action does not match the current position')
        assert(
            this.hostView ||
                (this.perspective.kind === 'player' &&
                    action.playerId === this.perspective.playerId),
            'Action belongs to another player'
        )
        const result = this.engine.executeCanonicalAction({ game, state, action })
        return this.record({ game, state, actions }, result, replayContext)
    }

    private async record(
        { game, actions }: StoredGame,
        result: ActionCascadeResult,
        replayContext?: ActionReplayContext
    ) {
        const now = new Date()
        for (const processed of result.processedActions) processed.createdAt = now
        const updatedGame = this.updatedGame(
            game,
            result.updatedState,
            result.processedActions.at(-1)
        )
        const projected = this.hostView
            ? result
            : Visibility.projectActionResult({
                  game: game,
                  result,
                  visibility: this.visibility,
                  perspective: this.perspective,
                  replay: { game: updatedGame, runtime: this.runtime }
              })
        this.host.lists.afterAction(
            withoutHostPlanning(this.runtime.planning, result.processedActions),
            result.updatedState,
            replayContext
        )
        await this.host.gameService.saveGameLocally({
            game: updatedGame,
            state: result.updatedState,
            actions: [...actions, ...result.processedActions]
        })
        return {
            game: updatedGame,
            actions: projected.processedActions,
            perspective: this.perspective
        }
    }

    async editReplay(_gameId: string, expectedRevision: number, edit: ReplayEdit) {
        const { seat } = this
        assertExists(seat, 'Only a Player has lists to edit')
        return this.host.lists.edit(seat, expectedRevision, edit)
    }

    async editPlan({ id }: Pick<Game, 'id'>, edit: PlanEdit) {
        const { seat } = this
        assertExists(seat, 'Only a Player has a plan')
        return this.inTurn(async () => {
            const result = this.host.plans.edit(seat, edit)
            await this.settlePlans(id)
            return result
        })
    }

    async playPlan({ id }: Pick<Game, 'id'>): Promise<void> {
        const { seat } = this
        assertExists(seat, 'Only a Player has a plan')
        await this.inTurn(async () => {
            await this.playPlansOf([seat], id)
            await this.settlePlans(id)
        })
    }

    /**
     * The site has plans played within a minute. Here that happens at once, except for what the
     * open game asks for itself.
     */
    private async settlePlans(gameId: string): Promise<void> {
        const { game, state } = await this.load(gameId)
        const others = game.players.map(({ id }) => id).filter((id) => id !== this.seat)
        await this.playPlansOf(others, gameId)
        const { seat: playerId } = this
        if (playerId === undefined) return
        const { steps } = this.host.plans.of(playerId)
        const move = nextPlanMove({ engine: this.engine, game, state, playerId }, steps)
        if (move && this.runtime.planning?.planningRole(move.action) === PlanningRole.Fails) {
            await this.playPlansOf([playerId], gameId)
        }
    }

    private async playPlansOf(playerIds: readonly string[], gameId: string): Promise<void> {
        const { plans } = this.host
        const stored = await this.load(gameId)
        const { game, state } = stored
        const played = playPlans(
            { engine: this.engine, game, state },
            { playerIds, failing: playerIds },
            (playerId) => plans.of(playerId).steps
        )
        if (!played) return
        const data = await this.record(stored, played.result)
        for (const [playerId, steps] of played.left) plans.write(playerId, steps)
        this.notify({
            type: NotificationCategory.Game,
            action: GameNotificationAction.AddProjectedActions,
            data
        })
        const { seat } = this
        if (seat === undefined || !played.left.has(seat)) return
        this.notify({
            type: NotificationCategory.Replay,
            action: ReplayNotificationAction.Plan,
            data: { gameId, plan: plans.of(seat) }
        })
    }

    private notify(notification: Omit<Notification, 'id'>) {
        void this.host.notificationService.emit({
            eventType: NotificationEventType.Data,
            channel: NotificationChannel.User,
            notification: { id: nanoid(), ...notification }
        })
    }

    async undoAction(clientGame: Game, actionId: string, extent: UndoExtent = {}) {
        return this.inTurn(() => this.undoSubmitted(clientGame, actionId, extent))
    }

    private async undoSubmitted(
        clientGame: Game,
        actionId: string,
        { keptActionIds = [], undoneStepIds = [] }: UndoExtent
    ) {
        const { seat } = this
        const { lists } = this.host
        const revision = seat === undefined ? 0 : lists.revisionOf(seat)
        const { game, state, actions } = await this.load(clientGame.id)
        const targetIndex = actions.findIndex((action) => action.id === actionId)
        const target = actions[targetIndex]
        assertExists(target, 'Undo action is unavailable')
        assert(isUndoTargetAt(actions, targetIndex), 'Undo cannot start partway through a turn')
        const suffix = actions.slice(targetIndex)
        if (!this.hostView) {
            assert(
                this.perspective.kind === 'player' && target.playerId === this.perspective.playerId,
                'Cannot undo another player’s action'
            )
            assert(!suffix.some((action) => action.revealsInfo), 'Cannot undo revealed information')
            assert(
                suffix.every(
                    (action) =>
                        action.source === ActionSource.System ||
                        action.playerId === target.playerId ||
                        isSameSimultaneousGroup(action, target)
                ),
                'Cannot undo across another player’s turn'
            )
        }
        const kept = suffix.filter(({ id }) => keptActionIds.includes(id))
        assert(
            kept.every((action) => canOutliveUndo(action, target)),
            'Undo can only keep later Actions of its own Player'
        )
        let restored = state
        const machineStates = new Map<string, string>()
        for (const action of suffix.toReversed()) {
            restored = this.engine.undoProcessedAction({ state: restored, action })
            machineStates.set(action.id, restored.machineState)
        }
        this.engine.validateCanonicalState(restored)
        const retained = actions.slice(0, targetIndex)
        const reapplied = suffix
            .slice(1)
            .filter((action) => isOtherPlayersGroupAction(action, target) || kept.includes(action))
            .map((action) => {
                const redo = structuredClone(action)
                delete redo.index
                delete redo.undoPatch
                return redo
            })
        const afterUndo = this.engine.actionsAfterUndo({
            undone: target,
            state: restored,
            game,
            reapplied
        })
        for (const redo of afterUndo) {
            const result = this.engine.executeCanonicalAction({
                game,
                state: restored,
                action: redo
            })
            restored = result.updatedState
            retained.push(...result.processedActions)
        }
        const updatedGame = this.updatedGame(game, restored, retained.at(-1))
        const history = this.hostView
            ? { actions: retained }
            : this.projectHistory(updatedGame, restored, retained)
        const actionReplay = { startIndex: 0, actions: [...history.actions] }
        const reappliedIds = new Set(retained.map(({ id }) => id))
        lists.afterUndo({
            undone: suffix.filter((action) => !this.runtime.planning?.planningRole(action)),
            reappliedIds,
            machineStates,
            firstRemovedIndex: target.index ?? targetIndex,
            postUndoIndex: restored.actionCount
        })
        await this.host.gameService.saveGameLocally({
            game: updatedGame,
            state: restored,
            actions: retained
        })
        const ended = this.startPlans({
            undone: suffix.filter(({ id }) => !reappliedIds.has(id))
        })
        const left =
            seat === undefined || undoneStepIds.length === 0
                ? {}
                : { plan: this.host.plans.leaveOut(seat, undoneStepIds) }
        await this.settlePlans(game.id)
        return {
            game: updatedGame,
            actionReplay,
            canonicalReplay: {
                ...actionReplay,
                userActions: actionReplay.actions
                    .filter((action) => action.source === ActionSource.User)
                    .map((action) => {
                        const copy = structuredClone(action)
                        delete copy.undoPatch
                        return copy
                    })
            },
            checksum: restored.actionChecksum,
            perspective: this.perspective,
            ...ended,
            ...left,
            ...(seat === undefined ? {} : lists.updateSince(seat, revision))
        }
    }

    async checkSync(gameId: string, checksum: number, index: number, replayRevision?: number) {
        const { state } = await this.load(gameId)
        const { seat } = this
        return {
            ...this.ownPlan(state),
            ...(seat === undefined || replayRevision === undefined
                ? {}
                : this.host.lists.updateSince(seat, replayRevision)),
            status:
                checksum === state.actionChecksum && index === state.actionCount - 1
                    ? GameSyncStatus.InSync
                    : GameSyncStatus.OutOfSync,
            actions: [],
            checksum: state.actionChecksum
        }
    }

    private get seat(): string | undefined {
        return !this.hostView && this.perspective.kind === 'player'
            ? this.perspective.playerId
            : undefined
    }

    private inTurn<Result>(work: () => Promise<Result>): Promise<Result> {
        const result = this.lastWork.then(work)
        this.lastWork = result.catch(() => {})
        return result
    }

    private get visibility() {
        const visibility = this.runtime.visibility
        assertExists(visibility, 'Protected mode requires a visibility definition')
        return visibility
    }

    private async load(gameId: string): Promise<StoredGame> {
        const { game, actions } = await this.host.gameService.loadGame(gameId)
        assertExists(game, 'Local game is unavailable')
        assertExists(
            Visibility.getGameVisibility(game, this.runtime),
            'Protected mode requires a Game started with protection'
        )
        const state = game.state
        assertExists(state, 'Local game has no state')
        this.engine.validateCanonicalState(state)
        return { game: omitGameState(game), state, actions }
    }

    private projectHistory(game: Game, state: GameState, actions: GameAction[]) {
        return Visibility.projectActionHistory({
            game: game,
            currentState: state,
            actions,
            visibility: this.visibility,
            perspective: this.perspective,
            replay: { game, runtime: this.runtime }
        })
    }

    private updatedGame(game: Game, state: GameState, lastAction?: GameAction): Game {
        return {
            ...game,
            activePlayerIds: [...state.activePlayerIds],
            status: state.result ? GameStatus.Finished : GameStatus.Started,
            result: state.result,
            winningPlayerIds: [...state.winningPlayerIds],
            finishedAt: state.result ? (game.finishedAt ?? new Date()) : undefined,
            updatedAt: new Date(),
            lastActionAt: lastAction?.createdAt,
            lastActionPlayerId: lastAction?.playerId
        }
    }
}
