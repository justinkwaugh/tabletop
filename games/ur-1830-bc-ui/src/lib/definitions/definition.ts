import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { UrInfo } from '@tabletop/ur-1830-bc'
import coverImg from '$lib/images/cover.webp'
import type { HydratedUrGameState, UrGameState } from '@tabletop/ur-1830-bc'

export const UiDefinition: GameUiDefinition<UrGameState, HydratedUrGameState> = {
    info: {
        ...UrInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities()
    },
    runtime: async () => {
        return (await import('./runtime.js')).UrUiRuntime
    }
}
