import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { PonteInfo } from '@tabletop/ponte-del-diavolo'
import type { PonteGameState, HydratedPonteGameState } from '@tabletop/ponte-del-diavolo'
import coverImg from '$lib/images/ponte-del-diavolo-cover.webp'

export const UiDefinition: GameUiDefinition<PonteGameState, HydratedPonteGameState> = {
    info: {
        ...PonteInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities()
    },
    runtime: async () => {
        return (await import('./runtime.js')).PonteUiRuntime
    }
}
