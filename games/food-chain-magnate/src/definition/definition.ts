import { defineGame } from '@tabletop/common'
import type { FoodChainProjectedState, HydratedFoodChainGameState } from '../model/gameState.js'
import { FoodChainInfo } from './info.js'
import { FoodChainRuntime } from './runtime.js'

export const Definition = defineGame<FoodChainProjectedState, HydratedFoodChainGameState>({
    info: FoodChainInfo,
    runtime: FoodChainRuntime
})
