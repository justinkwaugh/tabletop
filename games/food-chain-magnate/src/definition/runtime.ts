import { DefaultStateLogger, Visibility, type GameRuntime } from '@tabletop/common'
import {
    FoodChainGameState,
    FoodChainGameStateValidator,
    type FoodChainProjectedState,
    type HydratedFoodChainGameState
} from '../model/gameState.js'
import { FoodChainActionSchemas } from './actionSchemas.js'
import { FoodChainApiActions } from './apiActions.js'
import { FoodChainColors } from './colors.js'
import { FoodChainGameExploration } from './exploration.js'
import { FoodChainHydrator } from './hydrator.js'
import { FoodChainGameInitializer } from './initializer.js'
import { FoodChainProgression } from './progression.js'
import { FoodChainScoring } from './scoring.js'
import { FoodChainStateHandlers } from './stateHandlers.js'

export const FoodChainRuntime = {
    randomnessVersion: 1,
    exploration: new FoodChainGameExploration(),
    initializer: new FoodChainGameInitializer(),
    canonicalStateValidator: FoodChainGameStateValidator,
    hydrator: new FoodChainHydrator(),
    stateHandlers: FoodChainStateHandlers,
    apiActions: FoodChainApiActions,
    playerColors: FoodChainColors,
    scoring: new FoodChainScoring(),
    progression: new FoodChainProgression(),
    stateLogger: new DefaultStateLogger(),
    visibility: {
        state: Visibility.createProjector(FoodChainGameState),
        actions: Visibility.createActionProjector(FoodChainActionSchemas)
    }
} satisfies GameRuntime<FoodChainProjectedState, HydratedFoodChainGameState>
