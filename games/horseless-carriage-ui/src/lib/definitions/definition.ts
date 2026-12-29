import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    HorselessInfo,
    type HorselessProjectedState,
    type HydratedHorselessGameState
} from '@tabletop/horseless-carriage'
import coverImg from '$lib/images/horseless-carriage-cover.webp'

export const UiDefinition: GameUiDefinition<HorselessProjectedState, HydratedHorselessGameState> = {
    info: {
        ...HorselessInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => {
        return (await import('./runtime.js')).HorselessUiRuntime
    }
}
