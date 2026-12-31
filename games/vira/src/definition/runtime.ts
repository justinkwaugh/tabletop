import { DefaultStateLogger, type GameRuntime, Visibility } from '@tabletop/common'
import {
    ViraGameState,
    ViraGameStateValidator,
    type HydratedViraGameState,
    type ViraProjectedState
} from '../model/gameState.js'
import { ViraVisibilityPolicies } from '../model/visibility.js'
import { ViraActionSchemas } from './actionSchemas.js'
import { ViraApiActions } from './apiActions.js'
import { ViraColors } from './colors.js'
import { ViraHydrator } from './hydrator.js'
import { ViraGameInitializer } from './initializer.js'
import { ViraProgression } from './progression.js'
import { ViraScoring } from './scoring.js'
import { ViraStateHandlers } from './stateHandlers.js'

export const ViraRuntime = {
    randomnessVersion: 1,
    initializer: new ViraGameInitializer(),
    canonicalStateValidator: ViraGameStateValidator,
    hydrator: new ViraHydrator(),
    stateHandlers: ViraStateHandlers,
    apiActions: ViraApiActions,
    playerColors: ViraColors,
    stateLogger: new DefaultStateLogger(),
    scoring: new ViraScoring(),
    progression: new ViraProgression(),
    visibility: {
        state: Visibility.createProjector(ViraGameState, { policies: ViraVisibilityPolicies }),
        actions: Visibility.createActionProjector(ViraActionSchemas)
    }
} satisfies GameRuntime<ViraProjectedState, HydratedViraGameState>
