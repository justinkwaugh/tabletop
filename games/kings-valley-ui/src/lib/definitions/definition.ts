import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { KingsValleyInfo } from '@tabletop/kings-valley'
import type { KingsValleyGameState, HydratedKingsValleyGameState } from '@tabletop/kings-valley'
import coverImg from '$lib/images/kings-valley-cover.webp'

export const UiDefinition: GameUiDefinition<KingsValleyGameState, HydratedKingsValleyGameState> = {
    info: {
        ...KingsValleyInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => {
        return (await import('./runtime.js')).KingsValleyUiRuntime
    }
}
