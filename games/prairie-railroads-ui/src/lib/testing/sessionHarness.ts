import { flushSync } from 'svelte'
import {
    ActionSource,
    GameEngine,
    GameStorage,
    createCallGameAction,
    getPrng,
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
    AuctionKind,
    CARD_TOTALS,
    CardKind,
    GameEnd,
    HydratedDelegateBuild,
    HydratedPrairieGameState,
    MachineState,
    PRAIRIE_MAP,
    PrairieRuntime,
    isFinalPayoff,
    isLinkBuilt,
    startingCity,
    type PrairieProjectedState,
    type RailroadId
} from '@tabletop/prairie-railroads'
// The logic package's random legal player and test game, to reach positions on whichever map
// is wired without naming its cities.
import { randomAction } from '../../../../prairie-railroads/src/testing/bot.js'
import { scriptedPlayer } from '../../../../prairie-railroads/src/testing/completeGame.js'
import { MASTER_SEED, createGame } from '../../../../prairie-railroads/src/testing/game.js'
import { UiDefinition } from '$lib/definitions/definition.js'
import { PrairieUiRuntime } from '$lib/definitions/runtime.js'
import { PrairieGameSession } from '$lib/model/session.svelte.js'

const HARNESS_DEFINITION: GameUiDefinition<GameState, HydratedGameState> = {
    info: UiDefinition.info,
    async runtime() {
        return {
            ...PrairieRuntime,
            sessionClass: GameSession,
            colorizer: PrairieUiRuntime.colorizer,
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

const engine = new GameEngine(PrairieRuntime)
const open: PrairieGameSession[] = []

const STEP_LIMIT = 5000
const MOVE_STREAMS = 12

export type PlayedTable = { state: PrairieProjectedState; actions: GameAction[]; game: Game }

// Changes the starting state before any move, so the history stays whole from that start.
type Prepare = (state: PrairieProjectedState) => PrairieProjectedState

// A hotseat game, so the seat on screen is the one the state puts on the clock, as started,
// with its information marked protected.
function startTable(count: number, prepare: Prepare): PlayedTable {
    const { startedGame: game, initialState } = engine.startGame(
        { ...createGame(count), hotseat: true },
        { masterSeed: MASTER_SEED }
    )
    return { state: prepare(initialState), actions: [], game }
}

// Runs the action through the engine, keeping what it processed for the session's history.
export function played(table: PlayedTable, fields: GameAction): PlayedTable {
    const action = { ...fields, id: `a-${table.state.actionCount}` }
    const result = engine.executeAction({ action, state: table.state, game: table.game })
    return {
        ...table,
        state: result.updatedState,
        actions: [...table.actions, ...result.processedActions]
    }
}

export function hydrated(table: PlayedTable): HydratedPrairieGameState {
    return new HydratedPrairieGameState(structuredClone(table.state))
}

// The first position, in games of random legal moves from fixed streams, where the state
// holds before a move.
export function tableWhere(
    holds: (state: HydratedPrairieGameState, actions: readonly GameAction[]) => boolean,
    counts: readonly number[] = [3, 4, 5],
    prepare: Prepare = (state) => state
): PlayedTable {
    for (const count of counts) {
        for (let moveSeed = 1; moveSeed <= MOVE_STREAMS; moveSeed++) {
            const random = getPrng(moveSeed)
            let table = startTable(count, prepare)
            for (let step = 0; step < STEP_LIMIT && table.state.result === undefined; step++) {
                const state = hydrated(table)
                if (holds(state, table.actions)) {
                    return table
                }
                table = played(table, randomAction(state, random, step))
            }
        }
    }
    throw Error('No random game reached the position')
}

// Every position of a game of the scripted player aiming at the end, from the start to the
// finish. The scripted player heads for the west edge until it makes a Western Build, which
// random games on the board seldom reach.
function* scriptedTables(count: number, end: GameEnd): Generator<PlayedTable> {
    let table = startTable(count, (state) => state)
    const player = scriptedPlayer(end, table.state.turnManager.turnOrder[0])
    for (let step = 0; step < STEP_LIMIT && table.state.result === undefined; step++) {
        yield table
        const { playerId, input } = player(hydrated(table))
        table = played(table, {
            id: `scripted-${step}`,
            gameId: table.game.id,
            source: ActionSource.User,
            playerId,
            ...input
        })
    }
    yield table
}

// The first position, in scripted games aiming at either end, where the state holds before a
// move.
export function scriptedTableWhere(
    holds: (state: HydratedPrairieGameState) => boolean,
    counts: readonly number[] = [3, 4, 5]
): PlayedTable {
    for (const count of counts) {
        for (const end of [GameEnd.EighthPayDividends, GameEnd.OutOfCards]) {
            for (const table of scriptedTables(count, end)) {
                if (table.state.result === undefined && holds(hydrated(table))) {
                    return table
                }
            }
        }
    }
    throw Error('No scripted game reached the position')
}

// A scripted game played to the end it aims at.
export function scriptedFinishedTable(count: number, end: GameEnd): PlayedTable {
    let last: PlayedTable | undefined
    for (const table of scriptedTables(count, end)) {
        last = table
    }
    if (last?.state.result === undefined) {
        throw Error('The scripted game did not finish')
    }
    return last
}

// The first random game, of the given player counts and from the prepared start, played to an
// end that holds; more move streams widen the search for a rare end.
export function finishedTableWhere(
    holds: (table: PlayedTable) => boolean,
    {
        counts = [3, 4, 5],
        prepare = (state) => state,
        streams = MOVE_STREAMS,
        allIn = false
    }: { counts?: readonly number[]; prepare?: Prepare; streams?: number; allIn?: boolean } = {}
): PlayedTable {
    for (const count of counts) {
        for (let moveSeed = 1; moveSeed <= streams; moveSeed++) {
            const random = getPrng(moveSeed)
            let table = startTable(count, prepare)
            for (let step = 0; step < STEP_LIMIT && table.state.result === undefined; step++) {
                table = played(table, randomAction(hydrated(table), random, step, { allIn }))
            }
            if (table.state.result !== undefined && holds(table)) {
                return table
            }
        }
    }
    throw Error('No random game finished that way')
}

// The first random game, of the given player count, played to its end.
export function finishedTable(count = 4): PlayedTable {
    return finishedTableWhere(() => true, { counts: [count] })
}

// Every Pay Dividends card but the last has been played, so the first one played ends the game.
function lastDividendNext(state: PrairieProjectedState): PrairieProjectedState {
    const used = { ...state.used, [CardKind.PayDividends]: CARD_TOTALS[CardKind.PayDividends] - 1 }
    return { ...state, used }
}

// A finished game whose most money is held by more than one player.
export function tiedFinishedTable(): PlayedTable {
    return finishedTableWhere((table) => table.state.winningPlayerIds.length > 1, {
        prepare: lastDividendNext,
        streams: 80
    })
}

// A game ended by the eighth Pay Dividends played from a hand, which Undo may take back, unlike
// a drawn one.
export function playedEndTable(): PlayedTable {
    return finishedTableWhere(
        (table) =>
            table.actions.findLast((action) => action.source === ActionSource.User)?.type ===
            ActionType.PlayCard
    )
}

// A random game ended by the eighth Pay Dividends drawn from the deck, which no Undo takes back.
export function drawnEndTable(): PlayedTable {
    return finishedTableWhere(
        (table) =>
            table.actions.findLast((action) => action.source === ActionSource.User)?.type ===
            ActionType.DrawCard
    )
}

// Nothing is left to draw from the start, so a turn player runs out of cards.
function noDrawDeck(state: PrairieProjectedState): PrairieProjectedState {
    return { ...state, drawDeck: { ...state.drawDeck, items: [], remaining: 0 } }
}

// A game that ended because its turn player had no card to play and nothing to draw.
export function outOfCardsTable(): PlayedTable {
    return finishedTableWhere(
        (table) => table.actions.findLast(isFinalPayoff)?.metadata?.end === GameEnd.OutOfCards,
        { prepare: noDrawDeck }
    )
}

// A game the players called part way through: the first seat asked, every seat agreed, and the
// second seat was declared the winner.
export function calledTable(): PlayedTable {
    const table = cardChoiceTable()
    const seats = table.state.players.map((player) => player.playerId)
    return played(
        table,
        createCallGameAction({
            gameId: table.game.id,
            ballot: {
                initiatorPlayerId: seats[0],
                declaredWinnerId: seats[1],
                approvingPlayerIds: seats,
                decliningPlayerIds: []
            },
            players: table.game.players
        })
    )
}

// A new shareholder lays their railroad's free first segment, with a choice of segments.
export function freeBuildTable(): PlayedTable {
    return tableWhere((state) => state.machineState === MachineState.FreeBuild)
}

// The turn player builds with a Construct Track of their own, with no hand-over.
function buildingOwnCard(state: HydratedPrairieGameState): boolean {
    return (
        state.machineState === MachineState.ConstructingTrack &&
        state.isReadyToBuild() &&
        state.cardInPlay?.drawn === false &&
        !HydratedDelegateBuild.canDelegate(state, state.turnPlayerId())
    )
}

// The turn player chooses between cards of their own and the Draw deck.
export function cardChoiceTable(): PlayedTable {
    return tableWhere(
        (state) =>
            state.machineState === MachineState.ChoosingCard &&
            state.heldCardKinds(state.turnPlayerId()).length > 1 &&
            !state.drawDeck.isEmpty()
    )
}

// An initial offering is open after the given number of railroads have opened.
export function initialOfferingTable(opened: number): PlayedTable {
    return tableWhere(
        (state) =>
            state.machineState === MachineState.Bidding &&
            state.auction?.kind === AuctionKind.InitialOffering &&
            state.openRailroads().length === opened
    )
}

// The turn player builds with a personal card and may choose among railroads they control,
// one of which may make a double build.
export function railroadChoiceTable(): PlayedTable {
    return tableWhere((state) => {
        if (!buildingOwnCard(state)) {
            return false
        }
        const railroads = state.builderRailroads(state.turnPlayerId(), false)
        return (
            railroads.length > 1 &&
            railroads.some((railroadId) => state.doubleBuilds(railroadId).length > 0)
        )
    })
}

// The segments the railroad may build that start no double build.
export function singlesStartingNoDouble(
    state: HydratedPrairieGameState,
    railroadId: RailroadId
): string[] {
    const starts = state.doubleBuilds(railroadId).map(([start]) => start)
    return state.singleBuilds(railroadId).filter((linkId) => !starts.includes(linkId))
}

// The turn player picks among railroads of their own on a personal card, and one of them may
// build a segment that starts no double build.
export function singleBuildTable(): PlayedTable {
    return tableWhere((state) => {
        if (!buildingOwnCard(state)) {
            return false
        }
        const railroads = state.builderRailroads(state.turnPlayerId(), false)
        return (
            railroads.length > 1 &&
            railroads.some((railroadId) => singlesStartingNoDouble(state, railroadId).length > 0)
        )
    })
}

// The open segments that touch a railroad's starting city.
export function openAtStartingCity(
    state: HydratedPrairieGameState,
    railroadId: RailroadId
): string[] {
    const start = startingCity(state, railroadId)
    return state.map.links
        .filter(
            (trackLink) =>
                start !== undefined &&
                trackLink.ends.includes(start) &&
                !isLinkBuilt(state, trackLink.id)
        )
        .map((trackLink) => trackLink.id)
}

// The turn player builds with a card of their own, through a railroad able to build whose
// starting city still has an open segment.
export function openStartingCityTable(): PlayedTable {
    return tableWhere(
        (state) =>
            buildingOwnCard(state) &&
            state
                .builderRailroads(state.turnPlayerId(), false)
                .some((railroadId) => openAtStartingCity(state, railroadId).length > 0)
    )
}

// The turn player builds from a drawn Construct Track through one railroad of their own that
// could lay two segments or make a Western Build with a personal card.
export function drawnBuildTable(): PlayedTable {
    return tableWhere((state) => {
        if (
            state.machineState !== MachineState.ConstructingTrack ||
            !state.isReadyToBuild() ||
            state.cardInPlay?.drawn !== true ||
            HydratedDelegateBuild.canDelegate(state, state.turnPlayerId())
        ) {
            return false
        }
        const railroads = state.builderRailroads(state.turnPlayerId(), true)
        return (
            railroads.length === 1 &&
            state.singleBuilds(railroads[0]).length > 1 &&
            state.doubleBuilds(railroads[0]).length > 0
        )
    })
}

// The turn player builds with a personal card through one railroad only, which may make a
// double build.
export function loneRailroadTable(): PlayedTable {
    return tableWhere((state) => {
        if (!buildingOwnCard(state)) {
            return false
        }
        const railroads = state.builderRailroads(state.turnPlayerId(), false)
        return railroads.length === 1 && state.doubleBuilds(railroads[0]).length > 0
    })
}

// The turn player controls no railroad able to build and hands the build to one of several,
// one of which has tied controllers.
export function tiedDelegationTable(): PlayedTable {
    return tableWhere((state) => {
        if (
            state.machineState !== MachineState.ConstructingTrack ||
            !HydratedDelegateBuild.canDelegate(state, state.turnPlayerId())
        ) {
            return false
        }
        const railroads = state.buildableRailroads(state.buildsSingleOnly())
        return (
            railroads.length > 1 &&
            railroads.some((railroadId) => state.controllers(railroadId).length > 1) &&
            railroads.some((railroadId) => state.controllers(railroadId).length === 1)
        )
    })
}

// The turn player may make a Western Build among other builds, through their one railroad able
// to build, so the table opens with its targets lit. It comes from a scripted game: random games
// seldom reach the west edge.
export function westernBuildTable(): PlayedTable {
    return scriptedTableWhere(
        (state) =>
            buildingOwnCard(state) &&
            state.builderRailroads(state.turnPlayerId(), false).length === 1 &&
            state.westernBuildChoices(state.turnPlayerId()).length > 0 &&
            state.soleBuild(state.turnPlayerId()) === undefined
    )
}

// Every city on the growth chart has grown but the first two primaries, so most rolls find
// both of their cities grown and leave the card's player a choice of those two.
function grownButTwo(state: PrairieProjectedState): PrairieProjectedState {
    const chart = PRAIRIE_MAP.growthChart
    const kept = [...new Set(chart.map((row) => row.primaryId))].slice(0, 2)
    const cityIds = chart.flatMap((row) => [row.primaryId, row.secondaryId])
    return { ...state, grown: [...new Set(cityIds)].filter((cityId) => !kept.includes(cityId)) }
}

// The growth roll found both its cities grown, so the card's player chooses.
export function growthChoiceTable(): PlayedTable {
    return tableWhere(
        (state) => state.machineState === MachineState.ChoosingGrowth,
        [3, 4, 5],
        grownButTwo
    )
}

// A personal Offer Stock whose player may offer a treasury share or one of their own.
export function shareOfferTable(): PlayedTable {
    return tableWhere((state) => {
        if (
            state.machineState !== MachineState.OfferingStock ||
            state.cardInPlay?.drawn !== false
        ) {
            return false
        }
        const offers = state.shareOffers(state.turnPlayerId())
        return offers.some((offer) => offer.ownShare) && offers.some((offer) => !offer.ownShare)
    })
}

// Opens the table once its first state is on show, so the session is ready for the seat's input.
export async function openSessionOn(table: PlayedTable): Promise<PrairieGameSession> {
    return openSession(table, createHarnessAppContext(HARNESS_DEFINITION))
}

export type HeldSaves = {
    session: PrairieGameSession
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
): Promise<PrairieGameSession> {
    const bridgedContext = new BridgedContext({
        authorizationService: appContext.authorizationService,
        gameService: appContext.gameService,
        chatService: appContext.chatService,
        gameId: table.game.id
    })
    const session = new PrairieGameSession({
        gameService: appContext.gameService,
        bridgedContext,
        notificationService: appContext.notificationService,
        chatService: appContext.chatService,
        api: appContext.api,
        runtime: PrairieUiRuntime,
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
