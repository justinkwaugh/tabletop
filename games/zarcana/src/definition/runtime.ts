import { DefaultStateLogger, Visibility, type GameRuntime } from '@tabletop/common'
import {
    type HydratedZarcanaGameState,
    ZarcanaGameState,
    ZarcanaGameStateValidator,
    type ZarcanaProjectedState
} from '../model/gameState.js'
import { ZarcanaActionSchemas } from './actionSchemas.js'
import { ZarcanaApiActions } from './apiActions.js'
import { ZarcanaColors } from './colors.js'
import { ZarcanaGameExploration } from './exploration.js'
import { ZarcanaHydrator } from './hydrator.js'
import { ZarcanaGameInitializer } from './initializer.js'
import { ZarcanaScoring } from './scoring.js'
import { ZarcanaStateHandlers } from './stateHandlers.js'

export const ZarcanaRuntime = {
    randomnessVersion: 1,
    exploration: new ZarcanaGameExploration(),
    initializer: new ZarcanaGameInitializer(),
    canonicalStateValidator: ZarcanaGameStateValidator,
    hydrator: new ZarcanaHydrator(),
    stateHandlers: ZarcanaStateHandlers,
    apiActions: ZarcanaApiActions,
    playerColors: ZarcanaColors,
    scoring: new ZarcanaScoring(),
    stateLogger: new DefaultStateLogger(),
    visibility: {
        state: Visibility.createProjector(ZarcanaGameState),
        actions: Visibility.createActionProjector(ZarcanaActionSchemas)
    }
} satisfies GameRuntime<ZarcanaProjectedState, HydratedZarcanaGameState>
