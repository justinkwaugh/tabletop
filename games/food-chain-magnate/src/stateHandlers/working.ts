import type { HydratedAction } from '@tabletop/common'
import { EndTurn, isEndTurn } from '../actions/building.js'
import { stepProblem } from '../actions/shared.js'
import { hiresLeft, trainees, trainingsLeft } from '../actions/staff.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { endWorkTurn } from '../model/flow.js'
import { WorkStep, type HydratedFoodChainGameState } from '../model/gameState.js'
import {
    isDeveloperCard,
    isMarketeerCard,
    isRestaurantCard,
    isRouteBuyerCard,
    isSupplierCard,
    mayMoveRestaurants,
    unspent
} from '../model/work.js'
import { FoodChainStateHandler, type FoodChainContext } from './handler.js'

export class WorkingStateHandler extends FoodChainStateHandler {
    protected readonly accepts = [
        ActionType.Hire,
        ActionType.Train,
        ActionType.PlaceCampaign,
        ActionType.Produce,
        ActionType.CollectDrinks,
        ActionType.PlaceHouse,
        ActionType.PlaceGarden,
        ActionType.PlaceRestaurant,
        ActionType.MoveRestaurant,
        ActionType.EndTurn
    ]

    protected override available(playerId: string, state: HydratedFoodChainGameState) {
        if (state.turnPlayerId() !== playerId || !state.turn) return []
        const player = state.getPlayerState(playerId)
        const open = (step: WorkStep) => stepProblem(state, playerId, step) === undefined
        const anyone = (does: Parameters<typeof unspent>[2]) =>
            unspent(state, player, does).length > 0
        const developer = open(WorkStep.Houses) && anyone(isDeveloperCard)
        const result: [ActionType, boolean][] = [
            [ActionType.Hire, open(WorkStep.Recruit) && hiresLeft(player) > 0],
            [ActionType.Train, open(WorkStep.Train) && trainingsLeft(player, state.turn) > 0],
            [ActionType.PlaceCampaign, open(WorkStep.Marketing) && anyone(isMarketeerCard)],
            [ActionType.Produce, open(WorkStep.Supplies) && anyone(isSupplierCard)],
            [ActionType.CollectDrinks, open(WorkStep.Supplies) && anyone(isRouteBuyerCard)],
            [ActionType.PlaceHouse, developer],
            [ActionType.PlaceGarden, developer],
            [ActionType.PlaceRestaurant, open(WorkStep.Restaurants) && anyone(isRestaurantCard)],
            [ActionType.MoveRestaurant, open(WorkStep.Restaurants) && anyone(mayMoveRestaurants)],
            [ActionType.EndTurn, open(WorkStep.Restaurants)]
        ]
        return result
    }

    enter(context: FoodChainContext) {
        const state = context.gameState
        const playerId = state.turnPlayerId()
        state.activePlayerIds = playerId === undefined ? [] : [playerId]
        if (playerId !== undefined && this.hasNothingLeftToDo(playerId, state)) {
            context.addSystemAction(EndTurn, { playerId })
        }
    }

    private hasNothingLeftToDo(playerId: string, state: HydratedFoodChainGameState): boolean {
        const turn = state.turn
        if (!turn) return false
        const player = state.getPlayerState(playerId)
        return this.available(playerId, state).every(
            ([type, allowed]) =>
                !allowed ||
                type === ActionType.EndTurn ||
                (type === ActionType.Train && trainees(state, player, turn).length === 0)
        )
    }

    onAction(action: HydratedAction, context: FoodChainContext): MachineState {
        const state = context.gameState
        if (isEndTurn(action)) endWorkTurn(state)
        return state.turn ? MachineState.Working : MachineState.Dinnertime
    }
}
