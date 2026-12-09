import { flushSync } from 'svelte'
import {
    ActionSource,
    GameEngine,
    GameStorage,
    PlayerStatus,
    assertExists,
    type Game,
    type GameAction,
    type GameState,
    type HydratedGameState
} from '@tabletop/common'
import {
    BridgedContext,
    GameSession,
    createHarnessAppContext,
    type GameUiDefinition,
    type HarnessAppContext
} from '@tabletop/frontend-components'
import {
    ActionType,
    Definition,
    HydratedWabashGameState,
    MachineState,
    RailroadId,
    WabashRuntime,
    type WabashGameState
} from '@tabletop/wabash-cannonball'
import { UiDefinition } from '$lib/definitions/definition.js'
import { WabashUiRuntime } from '$lib/definitions/runtime.js'
import { WabashGameSession } from '$lib/model/session.svelte.js'

const HARNESS_DEFINITION: GameUiDefinition<GameState, HydratedGameState> = {
    info: UiDefinition.info,
    async runtime() {
        return {
            ...WabashRuntime,
            sessionClass: GameSession,
            colorizer: WabashUiRuntime.colorizer,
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

const engine = new GameEngine(WabashRuntime)
const open: WabashGameSession[] = []

export const SEATS = ['Dana', 'Rhys', 'Ann', 'Tovah', 'Imre', 'Bea'] as const

export function seatId(name: (typeof SEATS)[number]): string {
    return name.toLowerCase()
}

function createGame(count: number): Game {
    return {
        ...WabashRuntime.initializer.initializeGame(
            {
                id: 'wabash-session',
                typeId: Definition.info.id,
                ownerId: 'owner',
                seed: 11,
                config: {},
                players: SEATS.slice(0, count).map((name) => ({
                    id: seatId(name),
                    name,
                    isHuman: true,
                    status: PlayerStatus.Joined
                }))
            },
            Definition
        ),
        hotseat: true
    }
}

export type PlayedTable = { state: WabashGameState; actions: GameAction[]; game: Game }

type ActionFields = Record<string, unknown> & { type: ActionType }

// A hotseat game, so the seat on screen is the one the state puts on the clock.
export function startTable(count = 4): PlayedTable {
    const game = createGame(count)
    const { initialState } = engine.startGame(game, {
        masterSeed: '0123456789abcdef0123456789abcdef'
    })
    return { state: initialState, actions: [], game }
}

export function onTheClock(table: PlayedTable): string {
    const [playerId] = table.state.activePlayerIds
    assertExists(playerId, `No player is on the clock in ${table.state.machineState}`)
    return playerId
}

// Runs an action through the engine, keeping what it processed for the session's history.
export function played(table: PlayedTable, action: GameAction): PlayedTable {
    const result = engine.executeAction({
        action: { ...action, id: `a-${table.state.actionCount}` },
        state: table.state,
        game: table.game
    })
    return {
        ...table,
        state: result.updatedState,
        actions: [...table.actions, ...result.processedActions]
    }
}

// The player on the clock takes the action.
export function act(table: PlayedTable, fields: ActionFields): PlayedTable {
    return played(table, {
        id: '',
        gameId: table.state.gameId,
        source: ActionSource.User,
        playerId: onTheClock(table),
        ...fields
    })
}

export function hydrated(table: PlayedTable): HydratedWabashGameState {
    return new HydratedWabashGameState(structuredClone(table.state))
}

// Changes the state in place of moves that would reach it, for positions deep in a game.
export function edited(
    table: PlayedTable,
    change: (state: HydratedWabashGameState) => void
): PlayedTable {
    const state = hydrated(table)
    change(state)
    return { ...table, state: state.dehydrate() }
}

export type OpeningPrices = Partial<Record<RailroadId, [name: (typeof SEATS)[number], number]>>

const OPENING_PRICES: OpeningPrices = {
    [RailroadId.PA]: ['Dana', 7],
    [RailroadId.BO]: ['Rhys', 6],
    [RailroadId.CO]: ['Ann', 5],
    [RailroadId.NYC]: ['Tovah', 8]
}

// Each listed buyer opens its railroad at the price; every other bidder passes.
export function openedTable(prices: OpeningPrices = OPENING_PRICES): PlayedTable {
    let table = startTable(4)
    while (table.state.machineState === MachineState.ShareBidding) {
        const auction = table.state.shareAuction
        assertExists(auction, 'An opening auction is under way')
        const [buyer, price] = prices[auction.railroadId] ?? []
        const opening = auction.bidding.highBid === undefined
        table =
            buyer && onTheClock(table) === seatId(buyer) && opening
                ? act(table, { type: ActionType.PlaceBid, amount: price })
                : act(table, { type: ActionType.PassBid })
    }
    return table
}

// Opens the table once its first state is on show, so the session is ready for the seat's input.
export async function openSessionOn(table: PlayedTable): Promise<WabashGameSession> {
    return openSession(table, createHarnessAppContext(HARNESS_DEFINITION))
}

export type HeldSaves = {
    session: WabashGameSession
    // Lets the saves held so far land, and every later one with them.
    release: () => void
}

// Opens the table as a local game whose saves stay in flight until released, as on a slow
// connection: the session stays busy from an action until its save lands.
export async function openSessionHoldingSaves(table: PlayedTable): Promise<HeldSaves> {
    const appContext = createHarnessAppContext(HARNESS_DEFINITION)
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    appContext.gameService.saveGameLocally = () => held
    const session = await openSession(
        { ...table, game: { ...table.game, storage: GameStorage.Local } },
        appContext
    )
    return { session, release }
}

async function openSession(
    table: PlayedTable,
    appContext: HarnessAppContext
): Promise<WabashGameSession> {
    const bridgedContext = new BridgedContext({
        authorizationService: appContext.authorizationService,
        gameService: appContext.gameService,
        chatService: appContext.chatService,
        gameId: table.game.id
    })
    const session = new WabashGameSession({
        gameService: appContext.gameService,
        bridgedContext,
        notificationService: appContext.notificationService,
        chatService: appContext.chatService,
        api: appContext.api,
        runtime: WabashUiRuntime,
        game: table.game,
        state: table.state,
        actions: table.actions
    })
    open.push(session)
    flushSync()
    await session.waitForVisibleTransitionSettled()
    return session
}

export function disposeSessions(): void {
    for (const session of open.splice(0)) session.dispose()
}

// A railroad's shares sold, from the holder of each share: `holdings(dana, rhys, dana)` is two
// for Dana and one for Rhys.
export function holdings(...playerIds: string[]): Record<string, number> {
    const shares: Record<string, number> = {}
    for (const playerId of playerIds) shares[playerId] = (shares[playerId] ?? 0) + 1
    return shares
}
