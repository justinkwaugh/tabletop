import { DefaultStateLogger, type GameRuntime } from '@tabletop/common'
import {
    AmazonsGameStateValidator,
    type HydratedAmazonsGameState,
    type AmazonsGameState
} from '../model/gameState.js'
import { AmazonsHydrator } from './hydrator.js'
import { AmazonsGameInitializer } from './initializer.js'
import { AmazonsApiActions } from './apiActions.js'
import { AmazonsStateHandlers } from './stateHandlers.js'
import { AmazonsColors } from './colors.js'
import { AmazonsScoring } from './scoring.js'
import { AmazonsProgression } from './progression.js'

export const AmazonsRuntime: GameRuntime<AmazonsGameState, HydratedAmazonsGameState> = {
    randomnessVersion: 1,
    initializer: new AmazonsGameInitializer(),
    canonicalStateValidator: AmazonsGameStateValidator,
    hydrator: new AmazonsHydrator(),
    stateHandlers: AmazonsStateHandlers,
    apiActions: AmazonsApiActions,
    playerColors: AmazonsColors,
    stateLogger: new DefaultStateLogger(),
    scoring: new AmazonsScoring(),
    progression: new AmazonsProgression()
}
