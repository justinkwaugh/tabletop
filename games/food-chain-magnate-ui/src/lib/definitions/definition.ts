import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    FoodChainInfo,
    type FoodChainProjectedState,
    type HydratedFoodChainGameState
} from '@tabletop/food-chain-magnate'
import coverImg from '$lib/images/cover.webp'

export const UiDefinition: GameUiDefinition<FoodChainProjectedState, HydratedFoodChainGameState> = {
    info: {
        ...FoodChainInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => {
        return (await import('./runtime.js')).FoodChainUiRuntime
    }
}
