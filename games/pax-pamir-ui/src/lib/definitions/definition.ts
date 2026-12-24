import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { PaxInfo, type HydratedPaxGameState, type PaxGameState } from '@tabletop/pax-pamir'
import coverImg from '$lib/images/cover.webp'

export const UiDefinition: GameUiDefinition<PaxGameState, HydratedPaxGameState> = {
    info: {
        ...PaxInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => {
        return (await import('./runtime.js')).PaxUiRuntime
    }
}
