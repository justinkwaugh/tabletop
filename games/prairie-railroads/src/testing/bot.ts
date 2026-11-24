import {
    ActionSource,
    MachineContext,
    assertExists,
    pickRandom,
    type GameAction,
    type RandomFunction
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { PrairieRuntime } from '../definition/runtime.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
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
export function randomAction(
    state: HydratedPrairieGameState,
    random: RandomFunction,
    step: number
): GameAction {
    const [playerId] = state.activePlayerIds
    assertExists(playerId, `No active player in ${state.machineState}`)
    const moves = legalMoves(state, playerId)
    if (moves.length === 0) {
        throw Error(`${playerId} has no legal move in ${state.machineState}`)
    }
    return {
        id: `move-${step}`,
        gameId: state.gameId,
        source: ActionSource.User,
        playerId,
        ...pickRandom(moves, random)
    }
}
