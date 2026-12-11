import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import { MachineState } from './states.js'
import type { HydratedAmazonsGameState } from '../model/gameState.js'
import { MovingAmazonStateHandler } from '../stateHandlers/movingAmazon.js'
import { ShootingArrowStateHandler } from '../stateHandlers/shootingArrow.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'

export const AmazonsStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedAmazonsGameState>
> = {
    [MachineState.MovingAmazon]: new MovingAmazonStateHandler(),
    [MachineState.ShootingArrow]: new ShootingArrowStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
