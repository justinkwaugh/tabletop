import { DefaultStateLogger, Visibility, type GameRuntime } from '@tabletop/common'
import {
    AntiquityGameState,
    AntiquityGameStateValidator,
    type AntiquityProjectedState,
    type HydratedAntiquityGameState
} from '../model/gameState.js'
import { AntiquityActionSchemas } from './actionSchemas.js'
import { AntiquityApiActions } from './apiActions.js'
import { AntiquityColors } from './colors.js'
import { AntiquityGameExploration } from './exploration.js'
import { AntiquityHydrator } from './hydrator.js'
import { AntiquityGameInitializer } from './initializer.js'
import { AntiquityProgression } from './progression.js'
import { AntiquityScoring } from './scoring.js'
import { AntiquityStateHandlers } from './stateHandlers.js'

export const AntiquityRuntime = {
    randomnessVersion: 1,
    initializer: new AntiquityGameInitializer(),
    canonicalStateValidator: AntiquityGameStateValidator,
    hydrator: new AntiquityHydrator(),
    stateHandlers: AntiquityStateHandlers,
    apiActions: AntiquityApiActions,
    playerColors: AntiquityColors,
    progression: new AntiquityProgression(),
    exploration: new AntiquityGameExploration(),
    scoring: new AntiquityScoring(),
    stateLogger: new DefaultStateLogger(),
    visibility: {
        state: Visibility.createProjector(AntiquityGameState),
        actions: Visibility.createActionProjector(AntiquityActionSchemas)
    }
} satisfies GameRuntime<AntiquityProjectedState, HydratedAntiquityGameState>
