import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { StreetcarInfo } from '@tabletop/streetcar-suburb'
import type { StreetcarGameState, HydratedStreetcarGameState } from '@tabletop/streetcar-suburb'
import coverImg from '$lib/images/streetcar-suburb-cover.webp'

export const UiDefinition: GameUiDefinition<StreetcarGameState, HydratedStreetcarGameState> = {
    info: {
        ...StreetcarInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => {
        return (await import('./runtime.js')).StreetcarUiRuntime
    }
}
