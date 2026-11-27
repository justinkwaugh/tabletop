import { DefaultStateLogger, Visibility, type GameRuntime } from '@tabletop/common'
import {
    WabashGameState,
    WabashGameStateValidator,
    type HydratedWabashGameState
} from '../model/gameState.js'
import { WabashActionSchemas } from './actionSchemas.js'
import { WabashApiActions } from './apiActions.js'
import { WabashColors } from './colors.js'
import { WabashGameExploration } from './exploration.js'
import { WabashHydrator } from './hydrator.js'
import { WabashGameInitializer } from './initializer.js'
import { WabashProgression } from './progression.js'
import { WabashScoring } from './scoring.js'
import { WabashStateHandlers } from './stateHandlers.js'

export const WabashRuntime = {
    randomnessVersion: 1,
    exploration: new WabashGameExploration(),
    initializer: new WabashGameInitializer(),
    canonicalStateValidator: WabashGameStateValidator,
    hydrator: new WabashHydrator(),
    stateHandlers: WabashStateHandlers,
    apiActions: WabashApiActions,
    playerColors: WabashColors,
    scoring: new WabashScoring(),
    progression: new WabashProgression(),
    stateLogger: new DefaultStateLogger(),
    visibility: {
        state: Visibility.createProjector(WabashGameState),
        actions: Visibility.createActionProjector(WabashActionSchemas)
    }
} satisfies GameRuntime<WabashGameState, HydratedWabashGameState>
