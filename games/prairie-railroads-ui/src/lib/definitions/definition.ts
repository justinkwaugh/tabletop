import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { PrairieInfo } from '@tabletop/prairie-railroads'
import type { PrairieProjectedState, HydratedPrairieGameState } from '@tabletop/prairie-railroads'
import coverImg from '$lib/images/cover.webp'

export const UiDefinition: GameUiDefinition<PrairieProjectedState, HydratedPrairieGameState> = {
    info: {
        ...PrairieInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities()
    },
    runtime: async () => {
        return (await import('./runtime.js')).PrairieUiRuntime
    }
}
