import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    ZimbabweInfo,
    type HydratedZimbabweGameState,
    type ZimbabweGameState
} from '@tabletop/great-zimbabwe'
import coverImg from '$lib/images/cover.webp'

export const UiDefinition: GameUiDefinition<ZimbabweGameState, HydratedZimbabweGameState> = {
    info: {
        ...ZimbabweInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => {
        return (await import('./runtime.js')).ZimbabweUiRuntime
    }
}
