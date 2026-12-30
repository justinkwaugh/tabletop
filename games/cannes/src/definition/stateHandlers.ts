import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { DrawingTilesStateHandler } from '../stateHandlers/drawingTiles.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'
import { LayingTilesStateHandler } from '../stateHandlers/layingTiles.js'
import { MovingShipStateHandler } from '../stateHandlers/movingShip.js'
import { NetworkingStateHandler } from '../stateHandlers/networking.js'
import { ProducingStateHandler } from '../stateHandlers/producing.js'
import { MachineState } from './states.js'

export const CannesStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedCannesGameState>
> = {
    [MachineState.DrawingTiles]: new DrawingTilesStateHandler(),
    [MachineState.LayingTiles]: new LayingTilesStateHandler(),
    [MachineState.Networking]: new NetworkingStateHandler(),
    [MachineState.Producing]: new ProducingStateHandler(),
    [MachineState.MovingShip]: new MovingShipStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
