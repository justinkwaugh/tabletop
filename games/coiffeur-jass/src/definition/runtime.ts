import { DefaultStateLogger, type GameRuntime, Visibility } from '@tabletop/common'
import {
    CoiffeurJassGameState,
    CoiffeurJassGameStateValidator,
    type HydratedCoiffeurJassGameState,
    type CoiffeurJassProjectedState
} from '../model/gameState.js'
import { CoiffeurJassActionSchemas } from './actionSchemas.js'
import { CoiffeurJassApiActions } from './apiActions.js'
import { CoiffeurJassColors } from './colors.js'
import { CoiffeurJassHydrator } from './hydrator.js'
import { CoiffeurJassGameInitializer } from './initializer.js'
import { CoiffeurJassProgression } from './progression.js'
import { CoiffeurJassScoring } from './scoring.js'
import { CoiffeurJassStateHandlers } from './stateHandlers.js'

export const CoiffeurJassRuntime = {
    randomnessVersion: 1,
    initializer: new CoiffeurJassGameInitializer(),
    canonicalStateValidator: CoiffeurJassGameStateValidator,
    hydrator: new CoiffeurJassHydrator(),
    stateHandlers: CoiffeurJassStateHandlers,
    apiActions: CoiffeurJassApiActions,
    playerColors: CoiffeurJassColors,
    stateLogger: new DefaultStateLogger(),
    scoring: new CoiffeurJassScoring(),
    progression: new CoiffeurJassProgression(),
    visibility: {
        state: Visibility.createProjector(CoiffeurJassGameState),
        actions: Visibility.createActionProjector(CoiffeurJassActionSchemas)
    }
} satisfies GameRuntime<CoiffeurJassProjectedState, HydratedCoiffeurJassGameState>
