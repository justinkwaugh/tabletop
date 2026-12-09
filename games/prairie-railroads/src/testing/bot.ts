import {
    ActionSource,
    GameEngine,
    MachineContext,
    assert,
    assertExists,
    getPrng,
    pickRandom,
    type Game,
    type GameAction,
    type RandomFunction
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { PrairieRuntime } from '../definition/runtime.js'
import { PRAIRIE_MAP } from '../maps/maps.js'
import type { PrairieMap } from '../maps/prairieMap.js'
import { AuctionKind } from '../model/auction.js'
import type { HydratedPrairieGameState, PrairieGameState } from '../model/gameState.js'
import { MASTER_SEED, createGame, runtimeOn } from './game.js'
import type { PlayerInput } from './table.js'

// The largest raise a random bidder makes over the smallest bid, so auctions stay short.
const BID_SPREAD = 6

// Every concrete move of the given type the player may make now.
function movesOf(
    state: HydratedPrairieGameState,
    playerId: string,
    type: ActionType
): PlayerInput[] {
    switch (type) {
        case ActionType.PlaceBid: {
            const smallest = state.smallestBid()
            const most = Math.min(state.getPlayerState(playerId).cash, smallest + BID_SPREAD)
            return Array.from({ length: most - smallest + 1 }, (_, raise) => ({
                type,
                amount: smallest + raise
            }))
        }
        case ActionType.BuildTrack: {
            const due = state.freeBuild
            if (due) {
                return state
                    .freeFirstLinks(due.railroadId)
                    .map((linkId) => ({ type, railroadId: due.railroadId, linkIds: [linkId] }))
            }
            return state.trackBuilds(playerId).map((build) => ({ type, ...build }))
        }
        case ActionType.BuildWesternBuild:
            return state.westernBuildChoices(playerId).map((build) => ({ type, ...build }))
        case ActionType.PlayCard:
            return state.heldCardKinds(playerId).map((kind) => ({ type, kind }))
        case ActionType.ChooseGrowth:
            return state.growthChoices().map((cityId) => ({ type, cityId }))
        case ActionType.DelegateBuild:
            return state.delegations().map((delegation) => ({ type, ...delegation }))
        case ActionType.OfferShare:
            return state.shareOffers(playerId).map((offer) => ({ type, ...offer }))
        case ActionType.PassBid:
        case ActionType.DrawCard:
            return [{ type }]
        default:
            throw Error(`${type} is not a player's move`)
    }
}

function actionType(name: string): ActionType {
    const type = Object.values(ActionType).find((candidate) => candidate === name)
    assertExists(type, `Unknown action type ${name}`)
    return type
}

// Every legal move of the player, one entry per concrete choice.
export function legalMoves(state: HydratedPrairieGameState, playerId: string): PlayerInput[] {
    const handler = PrairieRuntime.stateHandlers[state.machineState]
    const context = new MachineContext({ gameConfig: {}, gameState: state })
    return handler
        .validActionsForPlayer(playerId, context)
        .flatMap((name) => movesOf(state, playerId, actionType(name)))
}

// A legal move chosen at random from the given stream, as an action of the first active player.
// Bidding all in, a bidder in an initial auction bids every dollar they have instead.
export function randomAction(
    state: HydratedPrairieGameState,
    random: RandomFunction,
    step: number,
    { allIn = false }: { allIn?: boolean } = {}
): GameAction {
    const [playerId] = state.activePlayerIds
    assertExists(playerId, `No active player in ${state.machineState}`)
    const moves = legalMoves(state, playerId)
    if (moves.length === 0) {
        throw Error(`${playerId} has no legal move in ${state.machineState}`)
    }
    const bidsAllIn =
        allIn &&
        state.auction?.kind === AuctionKind.InitialOffering &&
        moves.some((move) => move.type === ActionType.PlaceBid)
    return {
        id: `move-${step}`,
        gameId: state.gameId,
        source: ActionSource.User,
        playerId,
        ...(bidsAllIn
            ? { type: ActionType.PlaceBid, amount: state.getPlayerState(playerId).cash }
            : pickRandom(moves, random))
    }
}

const STEP_LIMIT = 5000

export type RandomGame = {
    game: Game
    initial: PrairieGameState
    final: PrairieGameState
    // Every processed action, the system's included, with the state it was applied to.
    history: { action: GameAction; before: PrairieGameState }[]
    // How many legal moves the acting player had at each of their actions.
    choices: number[]
}

// A game of random legal moves from a fixed master seed and move stream, in the given seat
// order or the seeded one, on the game's board unless another is named. Bidding all in, every
// initial share goes for all its buyer's cash, so the last initial auctions find nobody able to
// bid. It must finish: a game with no legal move left, or one running past the step limit, has
// stalled.
export function playRandomGame({
    count,
    moveSeed,
    order,
    map = PRAIRIE_MAP,
    allIn = false
}: {
    count: number
    moveSeed: number
    order?: string[]
    map?: PrairieMap
    allIn?: boolean
}): RandomGame {
    const runtime = runtimeOn(map)
    const engine = new GameEngine(runtime)
    const game = createGame(count)
    const initial = engine.startGame(game, {
        masterSeed: MASTER_SEED,
        ...(order ? { startingPositions: { playerIds: order } } : {})
    }).initialState
    const random = getPrng(moveSeed)
    const history: RandomGame['history'] = []
    const choices: number[] = []
    let state = initial
    for (let step = 0; state.result === undefined; step++) {
        assert(step < STEP_LIMIT, `The game stalled in ${state.machineState}`)
        const hydrated = runtime.hydrator.hydrateState(state)
        choices.push(legalMoves(hydrated, hydrated.activePlayerIds[0]).length)
        const action = randomAction(hydrated, random, step, { allIn })
        const result = engine.executeCanonicalAction({ game, state, action })
        let before = state
        for (const processed of result.processedActions) {
            history.push({ action: processed, before })
            before = engine.applyProcessedAction({ game, state: before, action: processed })
        }
        state = result.updatedState
    }
    return { game, initial, final: state, history, choices }
}
