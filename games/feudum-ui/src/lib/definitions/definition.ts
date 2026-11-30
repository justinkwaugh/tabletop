import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { FeudumInfo } from '@tabletop/feudum'
import type { FeudumProjectedState, HydratedFeudumGameState } from '@tabletop/feudum'
import { suppliedCover } from '$lib/art/cover.js'

export const UiDefinition: GameUiDefinition<FeudumProjectedState, HydratedFeudumGameState> = {
    info: {
        ...FeudumInfo,
        thumbnailUrl: suppliedCover ?? '',
        clientCapabilities: gameClientCapabilities()
    },
    runtime: async () => {
        return (await import('./runtime.js')).FeudumUiRuntime
    }
}
