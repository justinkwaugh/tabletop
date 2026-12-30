import type { HydratedAction } from '@tabletop/common'
import { type HydratedMoveRod, isMoveRod } from '../actions/moveRod.js'
import { type HydratedPlaceRod, isPlaceRod } from '../actions/placeRod.js'
import { type HydratedStartProducing, isStartProducing } from '../actions/startProducing.js'
import { RODS_PER_TURN } from '../components/setup.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedCannesGameState } from '../model/gameState.js'

export type NetworkAction = HydratedPlaceRod | HydratedMoveRod | HydratedStartProducing

export function isNetworkAction(
    action: HydratedAction,
    state: HydratedCannesGameState,
    playerId: string
): action is NetworkAction {
    if (isPlaceRod(action)) return state.canPlaceRod(playerId, action.link)
    if (isMoveRod(action)) return state.canMoveRod(playerId, action.from, action.to)
    return isStartProducing(action)
}

export function networkActions(state: HydratedCannesGameState, playerId: string): ActionType[] {
    const actions = [ActionType.StartProducing]
    if (state.turn.rods >= RODS_PER_TURN) return actions
    const moves = state.getPlayerState(playerId).rodsLeft() === 0
    return [...actions, moves ? ActionType.MoveRod : ActionType.PlaceRod]
}

export function afterNetworkAction(
    action: NetworkAction,
    state: HydratedCannesGameState
): MachineState {
    return isStartProducing(action) || state.turn.rods >= RODS_PER_TURN
        ? MachineState.Producing
        : MachineState.Networking
}
