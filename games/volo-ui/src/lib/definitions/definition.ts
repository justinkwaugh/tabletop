import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { VoloInfo } from '@tabletop/volo'
import type { VoloGameState, HydratedVoloGameState } from '@tabletop/volo'
import coverImg from '$lib/images/volo-cover.webp'

export const UiDefinition: GameUiDefinition<VoloGameState, HydratedVoloGameState> = {
    info: {
        ...VoloInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities()
    },
    runtime: async () => {
        return (await import('./runtime.js')).VoloUiRuntime
    }
}
