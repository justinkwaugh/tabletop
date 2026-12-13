import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedZimbabweGameState } from '../model/gameState.js'
import { ReligionAndCultureStateHandler } from '../stateHandlers/culture.js'
import { GenerosityStateHandler } from '../stateHandlers/generosity.js'
import {
    EndOfGameStateHandler,
    MythologiesStateHandler,
    RevenuesStateHandler
} from '../stateHandlers/rounds.js'
import { FirstMonumentsStateHandler } from '../stateHandlers/setup.js'
import { MachineState } from './states.js'

export const ZimbabweStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedZimbabweGameState>
> = {
    [MachineState.FirstMonuments]: new FirstMonumentsStateHandler(),
    [MachineState.Generosity]: new GenerosityStateHandler(),
    [MachineState.ReligionAndCulture]: new ReligionAndCultureStateHandler(),
    [MachineState.Revenues]: new RevenuesStateHandler(),
    [MachineState.Mythologies]: new MythologiesStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
