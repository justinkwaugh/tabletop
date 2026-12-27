import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import {
    RoadsAndBoatsInfo,
    type HydratedRoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '@tabletop/roads-and-boats'
import coverImg from '$lib/images/cover.webp'

export const UiDefinition: GameUiDefinition<
    RoadsAndBoatsProjectedState,
    HydratedRoadsAndBoatsGameState
> = {
    info: {
        ...RoadsAndBoatsInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => {
        return (await import('./runtime.js')).RoadsAndBoatsUiRuntime
    }
}
