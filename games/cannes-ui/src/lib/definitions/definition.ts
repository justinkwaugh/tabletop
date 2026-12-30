import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    CannesInfo,
    type CannesProjectedState,
    type HydratedCannesGameState
} from '@tabletop/cannes'
import coverImg from '$lib/images/cover.webp'

export const UiDefinition: GameUiDefinition<CannesProjectedState, HydratedCannesGameState> = {
    info: {
        ...CannesInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => {
        return (await import('./runtime.js')).CannesUiRuntime
    }
}
