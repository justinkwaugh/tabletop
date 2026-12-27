import { DefaultStateLogger, type GameRuntime, Visibility } from '@tabletop/common'
import {
    DoppelkopfGameState,
    DoppelkopfGameStateValidator,
    type HydratedDoppelkopfGameState,
    type DoppelkopfProjectedState
} from '../model/gameState.js'
import { DoppelkopfActionSchemas } from './actionSchemas.js'
import { DoppelkopfApiActions } from './apiActions.js'
import { DoppelkopfColors } from './colors.js'
import { DoppelkopfHydrator } from './hydrator.js'
import { DoppelkopfGameInitializer } from './initializer.js'
import { DoppelkopfProgression } from './progression.js'
import { DoppelkopfScoring } from './scoring.js'
import { DoppelkopfStateHandlers } from './stateHandlers.js'

export const DoppelkopfRuntime = {
    randomnessVersion: 1,
    initializer: new DoppelkopfGameInitializer(),
    canonicalStateValidator: DoppelkopfGameStateValidator,
    hydrator: new DoppelkopfHydrator(),
    stateHandlers: DoppelkopfStateHandlers,
    apiActions: DoppelkopfApiActions,
    playerColors: DoppelkopfColors,
    stateLogger: new DefaultStateLogger(),
    scoring: new DoppelkopfScoring(),
    progression: new DoppelkopfProgression(),
    visibility: {
        state: Visibility.createProjector(DoppelkopfGameState),
        actions: Visibility.createActionProjector(DoppelkopfActionSchemas)
    }
} satisfies GameRuntime<DoppelkopfProjectedState, HydratedDoppelkopfGameState>
