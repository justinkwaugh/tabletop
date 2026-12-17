import { DefaultStateLogger, type GameRuntime } from '@tabletop/common'
import {
    VoloGameStateValidator,
    type HydratedVoloGameState,
    type VoloGameState
} from '../model/gameState.js'
import { VoloHydrator } from './hydrator.js'
import { VoloGameInitializer } from './initializer.js'
import { VoloApiActions } from './apiActions.js'
import { VoloStateHandlers } from './stateHandlers.js'
import { VoloColors } from './colors.js'
import { VoloScoring } from './scoring.js'

export const VoloRuntime: GameRuntime<VoloGameState, HydratedVoloGameState> = {
    randomnessVersion: 1,
    initializer: new VoloGameInitializer(),
    canonicalStateValidator: VoloGameStateValidator,
    hydrator: new VoloHydrator(),
    stateHandlers: VoloStateHandlers,
    apiActions: VoloApiActions,
    playerColors: VoloColors,
    stateLogger: new DefaultStateLogger(),
    scoring: new VoloScoring()
}
