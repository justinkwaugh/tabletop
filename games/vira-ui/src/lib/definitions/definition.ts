import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { ViraInfo, type HydratedViraGameState, type ViraProjectedState } from '@tabletop/vira'
import coverImg from '$lib/images/cover.webp'

export const UiDefinition: GameUiDefinition<ViraProjectedState, HydratedViraGameState> = {
    info: {
        ...ViraInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => {
        return (await import('./runtime.js')).ViraUiRuntime
    }
}
