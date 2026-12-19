import { DefaultStateLogger, type GameRuntime } from '@tabletop/common'
import {
    PonteGameStateValidator,
    type HydratedPonteGameState,
    type PonteGameState
} from '../model/gameState.js'
import { PonteHydrator } from './hydrator.js'
import { PonteGameInitializer } from './initializer.js'
import { PonteApiActions } from './apiActions.js'
import { PonteStateHandlers } from './stateHandlers.js'
import { PonteColors } from './colors.js'
import { PonteScoring } from './scoring.js'

export const PonteRuntime: GameRuntime<PonteGameState, HydratedPonteGameState> = {
    randomnessVersion: 1,
    initializer: new PonteGameInitializer(),
    canonicalStateValidator: PonteGameStateValidator,
    hydrator: new PonteHydrator(),
    stateHandlers: PonteStateHandlers,
    apiActions: PonteApiActions,
    playerColors: PonteColors,
    stateLogger: new DefaultStateLogger(),
    scoring: new PonteScoring()
}
