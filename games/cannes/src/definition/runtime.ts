import { DefaultStateLogger, type GameRuntime, Visibility } from '@tabletop/common'
import {
    CannesGameState,
    CannesGameStateValidator,
    type CannesProjectedState,
    type HydratedCannesGameState
} from '../model/gameState.js'
import { CannesActionSchemas, CannesApiActions } from './apiActions.js'
import { CannesColors } from './colors.js'
import { CannesGameExploration } from './exploration.js'
import { CannesHydrator } from './hydrator.js'
import { CannesGameInitializer } from './initializer.js'
import { CannesProgression } from './progression.js'
import { CannesScoring } from './scoring.js'
import { CannesStateHandlers } from './stateHandlers.js'

export const CannesRuntime = {
    randomnessVersion: 1,
    initializer: new CannesGameInitializer(),
    canonicalStateValidator: CannesGameStateValidator,
    hydrator: new CannesHydrator(),
    stateHandlers: CannesStateHandlers,
    apiActions: CannesApiActions,
    playerColors: CannesColors,
    stateLogger: new DefaultStateLogger(),
    exploration: new CannesGameExploration(),
    scoring: new CannesScoring(),
    progression: new CannesProgression(),
    visibility: {
        state: Visibility.createProjector(CannesGameState),
        actions: Visibility.createActionProjector(CannesActionSchemas)
    }
} satisfies GameRuntime<CannesProjectedState, HydratedCannesGameState>
