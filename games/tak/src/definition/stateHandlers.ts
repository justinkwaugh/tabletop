import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import { MachineState } from './states.js'
import type { HydratedTakGameState } from '../model/gameState.js'
import { TakingTurnStateHandler } from '../stateHandlers/takingTurn.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'

export const TakStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedTakGameState>
> = {
    [MachineState.TakingTurn]: new TakingTurnStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
