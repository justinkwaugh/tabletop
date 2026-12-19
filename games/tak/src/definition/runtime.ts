import { DefaultStateLogger, type GameRuntime } from '@tabletop/common'
import {
    TakGameStateValidator,
    type HydratedTakGameState,
    type TakGameState
} from '../model/gameState.js'
import { TakHydrator } from './hydrator.js'
import { TakGameInitializer } from './initializer.js'
import { TakApiActions } from './apiActions.js'
import { TakStateHandlers } from './stateHandlers.js'
import { TakColors } from './colors.js'
import { TakScoring } from './scoring.js'

export const TakRuntime: GameRuntime<TakGameState, HydratedTakGameState> = {
    randomnessVersion: 1,
    initializer: new TakGameInitializer(),
    canonicalStateValidator: TakGameStateValidator,
    hydrator: new TakHydrator(),
    stateHandlers: TakStateHandlers,
    apiActions: TakApiActions,
    playerColors: TakColors,
    stateLogger: new DefaultStateLogger(),
    scoring: new TakScoring()
}
