import { DefaultStateLogger, Visibility, type GameRuntime } from '@tabletop/common'
import { PlayerColors } from '../components/setup.js'
import {
    PaxGameState,
    PaxGameStateValidator,
    type HydratedPaxGameState,
    type PaxProjectedState
} from '../model/gameState.js'
import { PaxActionSchemas } from './actionSchemas.js'
import { PaxApiActions } from './apiActions.js'
import { PaxGameExploration } from './exploration.js'
import { PaxHydrator } from './hydrator.js'
import { PaxGameInitializer } from './initializer.js'
import { PaxProgression } from './progression.js'
import { PaxScoring } from './scoring.js'
import { PaxStateHandlers } from './stateHandlers.js'

export const PaxRuntime = {
    randomnessVersion: 1,
    exploration: new PaxGameExploration(),
    initializer: new PaxGameInitializer(),
    canonicalStateValidator: PaxGameStateValidator,
    hydrator: new PaxHydrator(),
    stateHandlers: PaxStateHandlers,
    apiActions: PaxApiActions,
    playerColors: PlayerColors,
    scoring: new PaxScoring(),
    progression: new PaxProgression(),
    stateLogger: new DefaultStateLogger(),
    visibility: {
        state: Visibility.createProjector(PaxGameState),
        actions: Visibility.createActionProjector(PaxActionSchemas)
    }
} satisfies GameRuntime<PaxProjectedState, HydratedPaxGameState>
