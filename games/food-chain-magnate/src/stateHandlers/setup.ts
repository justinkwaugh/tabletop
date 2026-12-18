import type { HydratedAction } from '@tabletop/common'
import { mayPassFirstRestaurant } from '../actions/setup.js'
import { rulesOf } from '../definition/gameConfig.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { beginReserveChoice, beginRound } from '../model/flow.js'
import type { HydratedFoodChainGameState } from '../model/gameState.js'
import { FoodChainStateHandler, type FoodChainContext } from './handler.js'

export class FirstRestaurantsStateHandler extends FoodChainStateHandler {
    protected readonly accepts = [ActionType.PlaceFirstRestaurant, ActionType.PassFirstRestaurant]

    protected override available(playerId: string, state: HydratedFoodChainGameState) {
        const result: [ActionType, boolean][] = [
            [ActionType.PlaceFirstRestaurant, state.turnPlayerId() === playerId],
            [ActionType.PassFirstRestaurant, mayPassFirstRestaurant(state, playerId)]
        ]
        return result
    }

    enter(context: FoodChainContext) {
        const state = context.gameState
        const next = state.turnPlayerId()
        state.activePlayerIds = next === undefined ? [] : [next]
    }

    onAction(_action: HydratedAction, context: FoodChainContext): MachineState {
        const state = context.gameState
        if (state.turnPlayerId() !== undefined) return MachineState.FirstRestaurants
        return beginReserveChoice(state, rulesOf(context.gameConfig))
    }
}

export class ChoosingReserveStateHandler extends FoodChainStateHandler {
    protected readonly accepts = [ActionType.ChooseReserve]

    protected override available(playerId: string, state: HydratedFoodChainGameState) {
        const result: [ActionType, boolean][] = [
            [ActionType.ChooseReserve, state.activePlayerIds.includes(playerId)]
        ]
        return result
    }

    enter(_context: FoodChainContext) {}

    onAction(_action: HydratedAction, context: FoodChainContext): MachineState {
        const state = context.gameState
        return state.activePlayerIds.length > 0 ? MachineState.ChoosingReserve : beginRound(state)
    }
}
