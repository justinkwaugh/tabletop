import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedAntiquityGameState } from '../model/gameState.js'
import {
    BuildingCitiesStateHandler,
    BuryingFamineStateHandler,
    EndOfGameStateHandler,
    ExploringStateHandler,
    PlacingCitiesStateHandler,
    PollutingStateHandler,
    StoringGoodsStateHandler,
    WorkingCountrysideStateHandler
} from '../stateHandlers/deciding.js'
import { ResolvingStateHandler } from '../stateHandlers/resolving.js'
import { MachineState } from './states.js'

export const AntiquityStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedAntiquityGameState>
> = {
    [MachineState.PlacingCities]: new PlacingCitiesStateHandler(),
    [MachineState.BuildingCities]: new BuildingCitiesStateHandler(),
    [MachineState.WorkingCountryside]: new WorkingCountrysideStateHandler(),
    [MachineState.StoringGoods]: new StoringGoodsStateHandler(),
    [MachineState.Exploring]: new ExploringStateHandler(),
    [MachineState.BuryingFamine]: new BuryingFamineStateHandler(),
    [MachineState.Polluting]: new PollutingStateHandler(),
    [MachineState.Resolving]: new ResolvingStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
