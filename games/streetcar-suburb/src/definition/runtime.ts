import { DefaultStateLogger, type GameRuntime } from '@tabletop/common'
import {
    StreetcarGameStateValidator,
    type HydratedStreetcarGameState,
    type StreetcarGameState
} from '../model/gameState.js'
import { StreetcarHydrator } from './hydrator.js'
import { StreetcarGameInitializer } from './initializer.js'
import { StreetcarApiActions } from './apiActions.js'
import { StreetcarStateHandlers } from './stateHandlers.js'
import { StreetcarColors } from './colors.js'
import { StreetcarScoring } from './scoring.js'
import { StreetcarProgression } from './progression.js'

export const StreetcarRuntime: GameRuntime<StreetcarGameState, HydratedStreetcarGameState> = {
    randomnessVersion: 1,
    initializer: new StreetcarGameInitializer(),
    canonicalStateValidator: StreetcarGameStateValidator,
    hydrator: new StreetcarHydrator(),
    stateHandlers: StreetcarStateHandlers,
    apiActions: StreetcarApiActions,
    playerColors: StreetcarColors,
    stateLogger: new DefaultStateLogger(),
    scoring: new StreetcarScoring(),
    progression: new StreetcarProgression()
}
