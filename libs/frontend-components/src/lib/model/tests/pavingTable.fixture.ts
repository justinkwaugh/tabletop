import {
    assert,
    GameNotificationAction,
    GameStorage,
    NotificationCategory,
    type Game,
    type GameAction,
    type GameState,
    type Notification,
    type SeenPosition
} from '@tabletop/common'
import {
    createPavingGame,
    isPavingGameState,
    pavingGameInfo,
    pavingGameRuntime,
    type HydratedPavingGameState,
    type PavingGameState
} from '@tabletop/common/test-fixtures/paving-game'
import { DefaultColorizer } from '../../definition/gameColorizer.js'
import { DummyNotificationService } from '../../harness/dummyNotificationService.js'
import { HarnessAuthorizationService } from '../../harness/harnessAuthorizationService.svelte.js'
import { HarnessChatService } from '../../harness/harnessChatService.svelte.js'
import { HarnessGameService } from '../../harness/harnessGameService.svelte.js'
import { HarnessHostApi, type HarnessHost } from '../../harness/harnessHostApi.js'
import { HarnessLibraryService } from '../../harness/harnessLibraryService.js'
import { HarnessPlans } from '../../harness/harnessPlans.js'
import { HarnessReplayLists } from '../../harness/harnessReplayLists.js'
import { BridgedContext } from '../../services/bridges/bridgedContext.svelte.js'
import { NotificationChannel, NotificationEventType } from '../../services/notificationService.js'
import { GameSession } from '../gameSession.svelte.js'
import { settle } from './privateHandSession.fixture.js'

const { engine, ...opening } = createPavingGame()

export class PavingSession extends GameSession<PavingGameState, HydratedPavingGameState> {
    readonly shown: string[] = []
}

const uiRuntime = {
    ...pavingGameRuntime,
    sessionClass: PavingSession,
    exploration: {
        createFromCanonicalState: <T extends GameState>(state: T) => state,
        createFromProjectedState: <T extends GameState>({ state }: { state: T }) => state
    },
    colorizer: new DefaultColorizer(),
    gameUI: {
        load: async () => {
            throw Error('Session test does not render a table')
        },
        mount: () => {
            throw Error('Session test does not render a table')
        }
    }
}

class TableApi extends HarnessHostApi {
    override supportsPlanning = true
    override supportsKeepingOnUndo = true
    readonly askedToPlay: number[] = []
    readonly seen: (SeenPosition | undefined)[] = []
    beforeEdit?: () => void | Promise<void>
    isOffline = false
    /** A host from before an Undo could change the plan. */
    leavesPlanOnUndo = false

    override async applyAction(
        ...submission: Parameters<HarnessHostApi['applyAction']>
    ): ReturnType<HarnessHostApi['applyAction']> {
        if (this.isOffline) throw Error('Offline')
        const [game, action, ...rest] = submission
        this.seen.push(rest[2])
        // Like the backend, which takes an Action of an open group behind or ahead of the count.
        const index = (await this.getGame(game.id)).actions.length
        return super.applyAction(game, { ...action, index }, ...rest)
    }

    override async playPlan(game: Pick<Game, 'id'>) {
        this.askedToPlay.push((await this.getGame(game.id)).actions.length)
        await super.playPlan(game)
    }

    async playDuePlan(game: Pick<Game, 'id'>) {
        await super.playPlan(game)
    }

    override async undoAction(
        ...[game, actionId, extent]: Parameters<HarnessHostApi['undoAction']>
    ): ReturnType<HarnessHostApi['undoAction']> {
        if (this.isOffline) throw Error('Offline')
        const undoneStepIds = this.leavesPlanOnUndo ? [] : extent?.undoneStepIds
        return super.undoAction(game, actionId, { ...extent, undoneStepIds })
    }

    override async editPlan(...edit: Parameters<HarnessHostApi['editPlan']>) {
        const before = this.beforeEdit
        this.beforeEdit = undefined
        await before?.()
        if (this.isOffline) throw Error('Offline')
        return super.editPlan(...edit)
    }
}

export class PavingTable {
    readonly lists = new HarnessReplayLists()
    readonly plans = new HarnessPlans()
    readonly api: TableApi
    private readonly notifications = new DummyNotificationService()
    private stored: { game: Game; state: PavingGameState; actions: GameAction[] }
    private closers: (() => void)[] = []

    constructor(
        readonly playerId: string,
        {
            reserved = {},
            leftForLast = {}
        }: Partial<Pick<PavingGameState, 'reserved' | 'leftForLast'>> = {}
    ) {
        const { game, state } = structuredClone(opening)
        this.stored = {
            game: { ...game, storage: GameStorage.Remote, protectedInformation: true },
            state: { ...state, reserved: { ...state.reserved, ...reserved }, leftForLast },
            actions: []
        }
        const gameService: HarnessHost['gameService'] = {
            loadGame: async () => {
                const { game, state, actions } = structuredClone(this.stored)
                return { game: { ...game, state }, actions }
            },
            saveGameLocally: async ({ game, state, actions }) => {
                assert(isPavingGameState(state), 'Expected a paving game')
                this.stored = structuredClone({ game, state, actions })
            }
        }
        this.api = new TableApi(
            {
                gameService,
                notificationService: this.notifications,
                lists: this.lists,
                plans: this.plans
            },
            pavingGameRuntime,
            { kind: 'player', playerId }
        )
    }

    get history(): string[] {
        return this.stored.actions.map(named)
    }

    get plan(): string[] {
        return this.plans.of(this.playerId).steps.map(({ id }) => id)
    }

    async elsewhere(action: GameAction): Promise<void> {
        const { game, state, actions } = this.stored
        const result = engine.executeCanonicalAction({ game, state, action })
        this.stored = {
            game: { ...game, updatedAt: new Date() },
            state: result.updatedState,
            actions: [...actions, ...result.processedActions]
        }
        this.lists.afterAction(result.processedActions, result.updatedState)
        await this.notify({
            id: `heard-${action.id}`,
            action: GameNotificationAction.AddProjectedActions,
            data: structuredClone({
                game: this.stored.game,
                actions: result.processedActions,
                perspective: { kind: 'player', playerId: this.playerId }
            })
        })
    }

    /**
     * Another Player takes the whole game back and plays `actions` instead, which this client has
     * yet to hear of. Resolves to its news, in the order it happened.
     */
    async unheard(...actions: GameAction[]): Promise<(() => Promise<void>)[]> {
        const perspective = { kind: 'player', playerId: this.playerId }
        const news: Pick<Notification, 'action' | 'data'>[] = []
        const { game, state: played, actions: undone } = this.stored
        let state = undone
            .toReversed()
            .reduce((state, action) => engine.undoProcessedAction({ action, state }), played)
        const store = async (actions: GameAction[]) => {
            await aMoment()
            this.stored = { game: { ...game, updatedAt: new Date() }, state, actions }
            await aMoment()
        }
        await store([])
        news.push({
            action: GameNotificationAction.ReplaceProjectedActions,
            data: {
                game: this.stored.game,
                actionReplay: { startIndex: 0, actions: [] },
                checksum: state.actionChecksum,
                perspective
            }
        })
        for (const action of actions) {
            const result = engine.executeCanonicalAction({ game, state, action })
            state = result.updatedState
            await store([...this.stored.actions, ...result.processedActions])
            news.push({
                action: GameNotificationAction.AddProjectedActions,
                data: { game: this.stored.game, actions: result.processedActions, perspective }
            })
        }
        return structuredClone(news).map(
            (one, position) => () => this.notify({ id: `unheard-${position}`, ...one })
        )
    }

    private async notify(notification: Omit<Notification, 'type'>): Promise<void> {
        await this.notifications.emit({
            eventType: NotificationEventType.Data,
            channel: NotificationChannel.User,
            notification: { type: NotificationCategory.Game, ...notification }
        })
    }

    async aMinuteLater(): Promise<void> {
        await this.api.playDuePlan(this.stored.game)
    }

    async open(): Promise<PavingSession> {
        const authorizationService = new HarnessAuthorizationService()
        authorizationService.debugViewEnabled = false
        authorizationService.adminCapabilitiesEnabled = false
        const library = new HarnessLibraryService({
            info: { ...pavingGameInfo, thumbnailUrl: '' },
            runtime: async () => ({ ...uiRuntime, sessionClass: GameSession })
        })
        const gameService = new HarnessGameService(library, authorizationService)
        const chatService = new HarnessChatService()
        const { game, actions, hostReplay, plan } = await this.api.getGame(this.stored.game.id)
        const bridgedContext = new BridgedContext({
            authorizationService,
            gameService,
            chatService,
            gameId: game.id
        })
        const session = new PavingSession({
            gameService,
            chatService,
            notificationService: this.notifications,
            api: this.api,
            bridgedContext,
            runtime: uiRuntime,
            game,
            state: structuredClone(this.stored.state),
            actions,
            hostPerspective: { kind: 'player', playerId: this.playerId },
            hostReplay,
            plan
        })
        session.addGameStateChangeListener(async ({ to, action }) => {
            const fields = Object.keys(to.paved).toSorted().join('')
            session.shown.push(`${action ? named(action) : 'at once'}: ${fields}`)
        })
        session.listenToGame()
        this.closers.push(() => {
            session.dispose()
            bridgedContext.dispose()
        })
        await settled(session)
        session.shown.length = 0
        return session
    }

    close() {
        for (const close of this.closers) close()
    }
}

/** The host dates what happens by the millisecond. */
const aMoment = () => new Promise((resolve) => setTimeout(resolve, 2))

export async function settled(session: PavingSession): Promise<void> {
    for (let round = 0; round < 8; round++) await settle(session)
}

export function named({ id, type }: GameAction): string {
    return type === 'planAhead' || type === 'endPlan' ? type : id
}
