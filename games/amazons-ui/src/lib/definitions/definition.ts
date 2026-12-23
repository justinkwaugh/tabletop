import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { AmazonsInfo } from '@tabletop/amazons'
import type { AmazonsGameState, HydratedAmazonsGameState } from '@tabletop/amazons'
import coverImg from '$lib/images/amazons-cover.webp'

export const UiDefinition: GameUiDefinition<AmazonsGameState, HydratedAmazonsGameState> = {
    info: {
        ...AmazonsInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities()
    },
    runtime: async () => {
        return (await import('./runtime.js')).AmazonsUiRuntime
    }
}
