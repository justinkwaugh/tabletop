import { canonical, SeatLists, takeBack } from '@tabletop/feudum/testing'
import { flushSync } from 'svelte'
import {
    ActionSource,
    assertExists,
    type Game,
    type GameAction,
    GameEngine,
    GameNotificationAction,
    type GameState,
    GameStorage,
    GameSyncStatus,
    type HydratedGameState,
    NotificationCategory,
    PlayerStatus,
    playerUndoRestriction,
    type ActionReplayContext,
    type PlayerReplayUpdate,
    type ReplayCaptureKind,
    ReplayNotificationAction,
    type UserPreferences,
    Visibility
} from '@tabletop/common'
import {
    BridgedContext,
    GameSession,
    NotificationChannel,
    NotificationEventType,
    createHarnessAppContext,
    type GameUiDefinition,
    type HarnessAppContext
} from '@tabletop/frontend-components'
import {
    ActionType,
    Definition,
    type FeudumGameState,
    FeudumRuntime,
    type Good,
    HydratedFeudumGameState,
    MachineState,
    setupSeat,
    startingPawnOffers
} from '@tabletop/feudum'
import { UiDefinition } from '$lib/definitions/definition.js'
import { FeudumUiRuntime } from '$lib/definitions/runtime.js'
import { FeudumGameSession } from '$lib/model/session.svelte.js'

export const HARNESS_DEFINITION: GameUiDefinition<GameState, HydratedGameState> = {
    info: UiDefinition.info,
    async runtime() {
        return {
            ...FeudumRuntime,
            sessionClass: GameSession,
            colorizer: FeudumUiRuntime.colorizer,
            gameUI: {
                load: async () => {
                    throw Error('The session harness does not render a table')
                },
                mount: () => {
                    throw Error('The session harness does not render a table')
                }
            }
        }
    }
}

const HARNESS_USER = 'harness-user'
const SpectatorSeat = 'spectator'
const HotseatScreen = 'hotseat'
const MASTER_SEED = '0123456789abcdef0123456789abcdef'
const engine = new GameEngine(FeudumRuntime)

export async function settled(session: FeudumGameSession) {
    do {
        await new Promise((resolve) => setTimeout(resolve))
    } while (session.busy || session.updatingVisibleState)
    await session.waitForVisibleTransitionSettled()
    flushSync()
}

interface OpenSeat {
    readonly playerId: string
    readonly session: FeudumGameSession
    readonly appContext: HarnessAppContext
    readonly bridgedContext: BridgedContext
}

type HostMove = Record<string, unknown> & { type: ActionType }

interface HostTable {
    readonly game: Game
    readonly state: FeudumGameState
}

function newTable(numPlayers = 4, names?: readonly string[], recordedSeed?: string): HostTable {
    const game: Game = {
        ...FeudumRuntime.initializer.initializeGame(
            {
                id: 'feudum-session',
                typeId: Definition.info.id,
                ownerId: 'owner',
                seed: 7,
                config: {},
                players: Array.from({ length: numPlayers }, (_, index) => ({
                    id: `p${index + 1}`,
                    name: names?.[index] ?? `Player ${index + 1}`,
                    isHuman: true,
                    status: PlayerStatus.Joined
                }))
            },
            Definition
        ),
        hotseat: false,
        storage: GameStorage.Remote
    }
    const { startedGame, initialState } = engine.startGame(game, {
        masterSeed: recordedSeed ?? MASTER_SEED,
        // A recorded game was seated by its own seed.
        ...(recordedSeed === undefined
            ? { startingPositions: { playerIds: game.players.map(({ id }) => id) } }
            : {})
    })
    return { game: startedGame, state: canonical(initialState) }
}

export class FeudumHost {
    readonly game: Game
    state: FeudumGameState
    actions: GameAction[] = []
    savedLocally: Parameters<HarnessAppContext['gameService']['saveGameLocally']>[0] | undefined
    readonly sent = new Map<string, GameAction[]>()
    edits = 0
    private lists: SeatLists | undefined
    private readonly listsTold = new Map<string, number>()
    private refusing = false

    private readonly seats = new Map<string, OpenSeat>()
    private hostSends = 0

    constructor(
        numPlayers?: number,
        names?: readonly string[],
        recordedSeed?: string,
        { game, state }: HostTable = newTable(numPlayers, names, recordedSeed)
    ) {
        this.game = game
        this.state = state
    }

    static at(table: HostTable): FeudumHost {
        return new FeudumHost(undefined, undefined, undefined, table)
    }

    get order(): string[] {
        return this.state.turnManager.turnOrder
    }

    get setupSeat(): string {
        const playerId = setupSeat(this.state)
        assertExists(playerId, 'A seat is setting up')
        return playerId
    }

    /**
     * docs/host-side-replay.md As for a title that declares `replay`, from the next seat opened on.
     */
    keepLists() {
        this.lists = new SeatLists()
    }

    refuseNext() {
        this.refusing = true
    }

    edit(change: (state: HydratedFeudumGameState) => void) {
        this.edits += 1
        const state = new HydratedFeudumGameState(structuredClone(this.state))
        change(state)
        this.state = canonical(state.dehydrate())
    }

    private perspective(playerId: string): Visibility.Perspective {
        return playerId === SpectatorSeat ? { kind: 'spectator' } : { kind: 'player', playerId }
    }

    private gameFor(playerId: string): Game {
        const { state: _state, ...game } = structuredClone(this.game)
        return {
            ...game,
            activePlayerIds: [...this.state.activePlayerIds],
            players: game.players.map((player) => {
                const { userId: _userId, ...seat } = player
                return player.id === playerId ? { ...seat, userId: HARNESS_USER } : seat
            })
        }
    }

    projected(perspective: Visibility.Perspective) {
        return Visibility.projectActionHistory({
            currentState: this.state,
            actions: this.actions,
            visibility: FeudumRuntime.visibility,
            perspective,
            replay: { game: this.game, runtime: FeudumRuntime }
        })
    }

    private history(playerId: string) {
        return Visibility.projectActionHistory({
            currentState: this.state,
            actions: this.actions,
            visibility: FeudumRuntime.visibility,
            perspective: this.perspective(playerId),
            replay: { game: this.game, runtime: FeudumRuntime }
        })
    }

    openSpectator(): Promise<FeudumGameSession> {
        return this.openSeat(SpectatorSeat)
    }

    async openSeat(playerId: string, preferences?: UserPreferences): Promise<FeudumGameSession> {
        this.closeSeat(playerId)
        const appContext = createHarnessAppContext(HARNESS_DEFINITION)
        // One service serves every harness; a host tells each seat's own page.
        appContext.notificationService = Reflect.construct(
            appContext.notificationService.constructor,
            []
        )
        if (preferences) {
            const { authorizationService } = appContext
            const user = authorizationService.getSessionUser()
            authorizationService.getSessionUser = () => user && { ...user, preferences }
        }
        this.serve(appContext, playerId)
        const bridgedContext = new BridgedContext({
            authorizationService: appContext.authorizationService,
            gameService: appContext.gameService,
            chatService: appContext.chatService,
            gameId: this.game.id
        })
        const history = this.history(playerId)
        const session = new FeudumGameSession({
            gameService: appContext.gameService,
            bridgedContext,
            notificationService: appContext.notificationService,
            chatService: appContext.chatService,
            api: appContext.api,
            runtime: FeudumUiRuntime,
            game: this.gameFor(playerId),
            state: history.currentState,
            actions: [...history.actions],
            ...(this.lists ? { hostReplay: this.listsFor(playerId, this.lists) } : {})
        })
        this.seats.set(playerId, { playerId, session, appContext, bridgedContext })
        session.listenToGame()
        await settled(session)
        return session
    }

    private listsFor(playerId: string, lists: SeatLists) {
        const state = structuredClone(lists.stateOf(playerId))
        const revision = lists.revisionOf(playerId)
        this.listsTold.set(playerId, revision)
        return { revision, ...(state ? { state } : {}) }
    }

    private listsNews(playerId: string): { replayUpdate?: PlayerReplayUpdate } {
        const { lists } = this
        const replayUpdate = lists?.updateSince(playerId, this.listsTold.get(playerId) ?? 0)
        if (!lists || !replayUpdate) {
            return {}
        }
        this.listsTold.set(playerId, lists.revisionOf(playerId))
        return { replayUpdate: structuredClone(replayUpdate) }
    }

    private async tellLists({ playerId, appContext, session }: OpenSeat) {
        const { replayUpdate } = this.listsNews(playerId)
        if (!replayUpdate) {
            return
        }
        await appContext.notificationService.emit({
            eventType: NotificationEventType.Data,
            channel: NotificationChannel.User,
            notification: {
                id: `lists-${this.state.actionCount}-${playerId}`,
                type: NotificationCategory.Replay,
                action: ReplayNotificationAction.Update,
                data: { gameId: this.game.id, update: replayUpdate }
            }
        })
        await settled(session)
    }

    async openHotseat({ developerHarness = false } = {}): Promise<FeudumGameSession> {
        this.closeSeat(HotseatScreen)
        const appContext = createHarnessAppContext(HARNESS_DEFINITION)
        Object.defineProperty(appContext.gameService, 'developerHarness', {
            value: developerHarness
        })
        // The browser's own store: a spec has none, so the screen's save is kept here.
        appContext.gameService.saveGameLocally = async (saved) => {
            this.savedLocally = saved
        }
        const bridgedContext = new BridgedContext({
            authorizationService: appContext.authorizationService,
            gameService: appContext.gameService,
            chatService: appContext.chatService,
            gameId: this.game.id
        })
        const { state: _state, ...game } = structuredClone(this.game)
        const session = new FeudumGameSession({
            gameService: appContext.gameService,
            bridgedContext,
            notificationService: appContext.notificationService,
            chatService: appContext.chatService,
            api: appContext.api,
            runtime: FeudumUiRuntime,
            game: {
                ...game,
                activePlayerIds: [...this.state.activePlayerIds],
                hotseat: true,
                storage: GameStorage.Local
            },
            state: structuredClone(this.state),
            actions: structuredClone(this.actions)
        })
        this.seats.set(HotseatScreen, {
            playerId: HotseatScreen,
            session,
            appContext,
            bridgedContext
        })
        await settled(session)
        return session
    }

    private serve(appContext: HarnessAppContext, playerId: string) {
        Object.assign(appContext.api, {
            supportsHostReplay: this.lists !== undefined,
            applyAction: async (
                _game: Game,
                action: GameAction,
                replayContext?: ActionReplayContext
            ) => {
                if (this.refusing) {
                    this.refusing = false
                    // As a host at a distance: its answer finds the Action on its way to the
                    // screen.
                    await new Promise((answer) => setTimeout(answer))
                    throw new Error('The host refused the Action')
                }
                this.sent.set(playerId, [...(this.sent.get(playerId) ?? []), action])
                const result = this.execute(action, replayContext)
                await this.tellOthers(playerId, result)
                return {
                    actions: this.projectResult(result, playerId),
                    game: this.gameFor(playerId),
                    ...this.listsNews(playerId)
                }
            },
            undoAction: async (_game: Game, actionId: string) => {
                const undone = this.actions.slice(
                    this.actions.findIndex(({ id }) => id === actionId)
                )
                if (
                    undone[0].playerId !== playerId ||
                    playerUndoRestriction(undone, undone[0], playerId)
                ) {
                    throw new Error('The host refused the Undo')
                }
                const startIndex = this.undo(actionId)
                await this.tellOthersOfUndo(playerId, startIndex)
                return {
                    ...this.replayFor(playerId, startIndex),
                    ...this.listsNews(playerId)
                }
            },
            checkSync: async (_gameId: string, checksum: number) => ({
                status:
                    checksum === this.state.actionChecksum
                        ? GameSyncStatus.InSync
                        : GameSyncStatus.OutOfSync,
                actions: [...this.history(playerId).actions],
                checksum: this.state.actionChecksum
            }),
            getGame: async () => {
                const history = this.history(playerId)
                return {
                    game: { ...this.gameFor(playerId), state: history.currentState },
                    actions: [...history.actions]
                }
            }
        } satisfies Partial<HarnessAppContext['api']>)
    }

    private execute(action: GameAction, replayContext?: ActionReplayContext) {
        const result = engine.executeCanonicalAction({
            game: this.game,
            state: this.state,
            action
        })
        this.state = canonical(result.updatedState)
        this.actions.push(...result.processedActions)
        this.lists?.added(result.processedActions, this.state, replayContext)
        return result
    }

    private projectResult(result: ReturnType<FeudumHost['execute']>, playerId: string) {
        return Visibility.projectActionResult({
            result,
            visibility: FeudumRuntime.visibility,
            perspective: this.perspective(playerId),
            replay: { game: this.game, runtime: FeudumRuntime }
        }).processedActions
    }

    private undo(actionId: string, kind: ReplayCaptureKind = 'undo'): number {
        const { game, state, actions } = this
        const target = actions.find(({ id }) => id === actionId)
        assertExists(target, `The host holds Action ${actionId}`)
        assertExists(target.index, `Action ${actionId} has an index`)
        const back = takeBack({ game, state, played: actions }, target)
        this.state = canonical(back.state)
        this.actions = [...back.retained, ...back.redone]
        this.lists?.rolledBack(game, back, target, kind)
        return target.index
    }

    private replayFor(playerId: string, startIndex: number) {
        const perspective = this.perspective(playerId)
        const history = Visibility.projectActionHistory({
            currentState: this.state,
            actions: this.actions.filter(({ index }) => index !== undefined && index >= startIndex),
            startIndex,
            visibility: FeudumRuntime.visibility,
            perspective,
            replay: { game: this.game, runtime: FeudumRuntime }
        })
        const actionReplay = { startIndex: history.startIndex, actions: [...history.actions] }
        return {
            game: this.gameFor(playerId),
            redoneActions: [],
            actionReplay,
            canonicalReplay: { ...actionReplay, userActions: [] },
            checksum: this.state.actionChecksum,
            perspective
        }
    }

    private async tellOthers(
        sender: string | undefined,
        result: ReturnType<FeudumHost['execute']>
    ) {
        for (const seat of this.seats.values()) {
            const { playerId, appContext, session } = seat
            if (playerId !== sender) {
                await appContext.notificationService.emit({
                    eventType: NotificationEventType.Data,
                    channel: NotificationChannel.User,
                    notification: {
                        id: `added-${this.state.actionCount}-${playerId}`,
                        type: NotificationCategory.Game,
                        action: GameNotificationAction.AddProjectedActions,
                        data: {
                            game: this.gameFor(playerId),
                            actions: this.projectResult(result, playerId),
                            perspective: this.perspective(playerId)
                        }
                    }
                })
                await settled(session)
                await this.tellLists(seat)
            }
        }
    }

    private async tellOthersOfUndo(sender: string | undefined, startIndex: number) {
        for (const seat of this.seats.values()) {
            const { playerId, appContext, session } = seat
            if (playerId !== sender) {
                const { game, actionReplay, checksum, perspective } = this.replayFor(
                    playerId,
                    startIndex
                )
                await appContext.notificationService.emit({
                    eventType: NotificationEventType.Data,
                    channel: NotificationChannel.User,
                    notification: {
                        id: `replaced-${this.state.actionCount}-${playerId}`,
                        type: NotificationCategory.Game,
                        action: GameNotificationAction.ReplaceProjectedActions,
                        data: { game, actionReplay, checksum, perspective }
                    }
                })
                await settled(session)
                await this.tellLists(seat)
            }
        }
    }

    async takeBackFrom(index: number) {
        await this.tellOthersOfUndo(undefined, this.undo(this.actions[index].id))
    }

    /**
     * docs/user-interactions.md, Redo: a passed undo vote puts each seat's Actions in its queue.
     */
    async voteBackTo(index: number) {
        await this.tellOthersOfUndo(undefined, this.undo(this.actions[index].id, 'undoVote'))
    }

    takeBackUnheard(index: number) {
        if (index < this.actions.length) {
            this.undo(this.actions[index].id)
        }
    }

    private hostAction(playerId: string, move: HostMove): GameAction {
        this.hostSends += 1
        return {
            id: `host-${this.hostSends}`,
            gameId: this.game.id,
            source: ActionSource.User,
            playerId,
            ...move
        }
    }

    async send(playerId: string, move: HostMove) {
        await this.tellOthers(undefined, this.execute(this.hostAction(playerId, move)))
    }

    /** It is told as another viewer's, so nothing of it is applied. */
    async tellOf(playerId: string, index: number) {
        const last = this.actions.at(-1)
        const other = this.order.find((one) => one !== playerId)
        assertExists(last, 'The game has an Action')
        assertExists(other, 'Another seat plays')
        await this.seats.get(playerId)?.appContext.notificationService.emit({
            eventType: NotificationEventType.Data,
            channel: NotificationChannel.User,
            notification: {
                id: `told-${index}`,
                type: NotificationCategory.Game,
                action: GameNotificationAction.AddProjectedActions,
                data: {
                    game: this.gameFor(playerId),
                    actions: [{ ...last, index }],
                    perspective: this.perspective(other)
                }
            }
        })
    }

    sendUnheard(playerId: string, move: HostMove) {
        this.execute(this.hostAction(playerId, move))
    }

    /** `apart` is in ms. */
    playRecorded(inputs: readonly Pick<GameAction, 'type' | 'playerId'>[], apart: number) {
        for (const [index, input] of inputs.entries()) {
            this.execute({
                ...input,
                id: `recorded-${index}`,
                gameId: this.game.id,
                source: ActionSource.User
            })
        }
        const now = Date.now()
        const before = (count: number) => new Date(now - count * apart)
        this.actions.forEach((action, index) => {
            action.createdAt = before(this.actions.length - index)
        })
        this.game.createdAt = before(this.actions.length + 1)
        if (this.state.result) {
            this.game.finishedAt = before(1)
        }
    }

    async reconcile(playerId: string) {
        const seat = this.seats.get(playerId)
        assertExists(seat, `Seat ${playerId} is open`)
        await seat.appContext.notificationService.emit({
            eventType: NotificationEventType.Discontinuity,
            channel: NotificationChannel.User
        })
        await settled(seat.session)
    }

    /** R-1.4.8 In setup order. */
    async playStartingGoods(
        goodsOf: (playerId: string) => { goods: Good[]; sulfurToBarrel?: boolean } = () => ({
            goods: ['saltpeter', 'sulfur', 'iron']
        }),
        seats = Number.POSITIVE_INFINITY
    ) {
        for (let played = 0; played < seats; played += 1) {
            if (this.state.machineState !== MachineState.ChoosingStartingGoods) {
                return
            }
            const playerId = this.setupSeat
            await this.send(playerId, {
                type: ActionType.ChooseStartingGoods,
                ...goodsOf(playerId)
            })
        }
    }

    /** R-1.4.9 Each its first offer. */
    async playStartingPawns(seats = Number.POSITIVE_INFINITY) {
        for (let played = 0; played < seats; played += 1) {
            if (this.state.machineState !== MachineState.PlacingStartingPawn) {
                return
            }
            const playerId = this.setupSeat
            const offers = startingPawnOffers(new HydratedFeudumGameState(this.state), playerId)
            await this.send(playerId, {
                type: ActionType.PlaceStartingPawn,
                character: offers.characters[0].character,
                spaceId: offers.spaces[0]
            })
        }
    }

    close() {
        for (const playerId of [...this.seats.keys()]) {
            this.closeSeat(playerId)
        }
    }

    private closeSeat(playerId: string) {
        const seat = this.seats.get(playerId)
        if (seat) {
            seat.session.stopListeningToGame()
            seat.session.dispose()
            seat.bridgedContext.dispose()
            this.seats.delete(playerId)
        }
    }
}
