import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import {
    AuctioningStateHandler,
    BuildingWonderStateHandler,
    ChoosingHomesStateHandler,
    EndOfGameStateHandler,
    FiringPlantsStateHandler,
    FleeingStateHandler,
    GivingUpBoatsStateHandler,
    SettingOrderStateHandler,
    TradingStateHandler,
    WorkingStateHandler
} from '../stateHandlers/deciding.js'
import { ResolvingStateHandler } from '../stateHandlers/resolving.js'
import { MachineState } from './states.js'

export const RoadsAndBoatsStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedRoadsAndBoatsGameState>
> = {
    [MachineState.Auctioning]: new AuctioningStateHandler(),
    [MachineState.ChoosingHomes]: new ChoosingHomesStateHandler(),
    [MachineState.FiringPlants]: new FiringPlantsStateHandler(),
    [MachineState.Working]: new WorkingStateHandler(),
    [MachineState.SettingOrder]: new SettingOrderStateHandler(),
    [MachineState.Trading]: new TradingStateHandler(),
    [MachineState.BuildingWonder]: new BuildingWonderStateHandler(),
    [MachineState.Fleeing]: new FleeingStateHandler(),
    [MachineState.GivingUpBoats]: new GivingUpBoatsStateHandler(),
    [MachineState.Resolving]: new ResolvingStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
