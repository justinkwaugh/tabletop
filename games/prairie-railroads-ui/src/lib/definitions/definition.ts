import type { GameUiDefinition } from '@tabletop/frontend-components/definition/gameUiDefinition'
import { PrairieInfo } from '@tabletop/prairie-railroads'
import type { PrairieGameState, HydratedPrairieGameState } from '@tabletop/prairie-railroads'
import coverImg from '$lib/images/cover.jpg'

export const UiDefinition: GameUiDefinition<PrairieGameState, HydratedPrairieGameState> = {
    info: {
        ...PrairieInfo,
        thumbnailUrl: coverImg
    },
    runtime: async () => {
        return (await import('./runtime.js')).PrairieUiRuntime
    }
}
