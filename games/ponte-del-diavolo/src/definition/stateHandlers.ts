import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import { MachineState } from './states.js'
import type { HydratedPonteGameState } from '../model/gameState.js'
import { BuildingStateHandler } from '../stateHandlers/building.js'
import { PlacingSecondTileStateHandler } from '../stateHandlers/placingSecondTile.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'

export const PonteStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedPonteGameState>
> = {
    [MachineState.Building]: new BuildingStateHandler(),
    [MachineState.PlacingSecondTile]: new PlacingSecondTileStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
