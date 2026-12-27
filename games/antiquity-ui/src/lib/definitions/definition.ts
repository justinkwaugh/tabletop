import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    AntiquityInfo,
    type AntiquityProjectedState,
    type HydratedAntiquityGameState
} from '@tabletop/antiquity'
import coverImg from '$lib/images/antiquity-cover.webp'

export const UiDefinition: GameUiDefinition<AntiquityProjectedState, HydratedAntiquityGameState> = {
    info: {
        ...AntiquityInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => {
        return (await import('./runtime.js')).AntiquityUiRuntime
    }
}
