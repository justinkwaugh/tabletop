import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import { MachineState } from './states.js'
import type { HydratedKingsValleyGameState } from '../model/gameState.js'
import { MovingStateHandler } from '../stateHandlers/moving.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'

export const KingsValleyStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedKingsValleyGameState>
> = {
    [MachineState.Moving]: new MovingStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
