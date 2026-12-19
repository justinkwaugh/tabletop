import type { GameUIRuntime } from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    FoodChainRuntime,
    type FoodChainProjectedState,
    type HydratedFoodChainGameState
} from '@tabletop/food-chain-magnate'
import { mountDynamicComponent } from '@tabletop/frontend-components/utils/dynamicComponent'
import GameTable from '../components/GameTable.svelte'
import { FoodChainGameSession } from '$lib/model/session.svelte.js'
import { FoodChainColorizer } from './colorizer.js'
import { FoodChainSeatPalette } from './seatPalette.js'
import '../../app.css'

export const FoodChainUiRuntime: GameUIRuntime<
    FoodChainProjectedState,
    HydratedFoodChainGameState
> = {
    ...FoodChainRuntime,
    gameUI: {
        component: GameTable,
        load: async () => GameTable,
        mount: mountDynamicComponent
    },
    sessionClass: FoodChainGameSession,
    colorizer: new FoodChainColorizer(),
    playerColorPalette: FoodChainSeatPalette
}
