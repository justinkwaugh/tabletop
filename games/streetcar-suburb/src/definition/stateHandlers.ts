import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import { MachineState } from './states.js'
import type { HydratedStreetcarGameState } from '../model/gameState.js'
import { DevelopingStateHandler } from '../stateHandlers/developing.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'

export const StreetcarStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedStreetcarGameState>
> = {
    [MachineState.Developing]: new DevelopingStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
