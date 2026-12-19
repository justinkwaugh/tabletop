import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { TakInfo } from '@tabletop/tak'
import type { TakGameState, HydratedTakGameState } from '@tabletop/tak'
import coverImg from '$lib/images/tak-cover.webp'

export const UiDefinition: GameUiDefinition<TakGameState, HydratedTakGameState> = {
    info: {
        ...TakInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities()
    },
    runtime: async () => {
        return (await import('./runtime.js')).TakUiRuntime
    }
}
