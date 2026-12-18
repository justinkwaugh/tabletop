import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedFoodChainGameState } from '../model/gameState.js'
import {
    CleanUpStateHandler,
    DinnertimeStateHandler,
    PizzaRadiosStateHandler,
    EndOfGameStateHandler,
    OrderOfBusinessStateHandler,
    PaydayStateHandler,
    RestructuringStateHandler
} from '../stateHandlers/rounds.js'
import {
    ChoosingReserveStateHandler,
    FirstRestaurantsStateHandler
} from '../stateHandlers/setup.js'
import { WorkingStateHandler } from '../stateHandlers/working.js'
import { MachineState } from './states.js'

export const FoodChainStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedFoodChainGameState>
> = {
    [MachineState.FirstRestaurants]: new FirstRestaurantsStateHandler(),
    [MachineState.ChoosingReserve]: new ChoosingReserveStateHandler(),
    [MachineState.Restructuring]: new RestructuringStateHandler(),
    [MachineState.OrderOfBusiness]: new OrderOfBusinessStateHandler(),
    [MachineState.Working]: new WorkingStateHandler(),
    [MachineState.Dinnertime]: new DinnertimeStateHandler(),
    [MachineState.PizzaRadios]: new PizzaRadiosStateHandler(),
    [MachineState.Payday]: new PaydayStateHandler(),
    [MachineState.CleanUp]: new CleanUpStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
