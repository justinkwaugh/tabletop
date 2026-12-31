import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { ZarkCityInfo } from '@tabletop/zark-city'
import type { ZarkCityProjectedState, HydratedZarkCityGameState } from '@tabletop/zark-city'
import coverImg from '$lib/images/zark-city-cover.webp'

export const UiDefinition: GameUiDefinition<ZarkCityProjectedState, HydratedZarkCityGameState> = {
    info: {
        ...ZarkCityInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => {
        return (await import('./runtime.js')).ZarkCityUiRuntime
    }
}
