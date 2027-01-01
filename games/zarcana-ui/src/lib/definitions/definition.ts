import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { ZarcanaInfo } from '@tabletop/zarcana'
import type { ZarcanaProjectedState, HydratedZarcanaGameState } from '@tabletop/zarcana'
import coverImg from '$lib/images/zarcana-cover.webp'

export const UiDefinition: GameUiDefinition<ZarcanaProjectedState, HydratedZarcanaGameState> = {
    info: {
        ...ZarcanaInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => {
        return (await import('./runtime.js')).ZarcanaUiRuntime
    }
}
