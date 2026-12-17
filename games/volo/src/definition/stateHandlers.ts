import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import { MachineState } from './states.js'
import type { HydratedVoloGameState } from '../model/gameState.js'
import { TakingTurnStateHandler } from '../stateHandlers/takingTurn.js'
import { ClearingRegionsStateHandler } from '../stateHandlers/clearingRegions.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'

export const VoloStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedVoloGameState>
> = {
    [MachineState.TakingTurn]: new TakingTurnStateHandler(),
    [MachineState.ClearingRegions]: new ClearingRegionsStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
