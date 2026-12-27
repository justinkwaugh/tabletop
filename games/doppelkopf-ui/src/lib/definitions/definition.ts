import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { DoppelkopfInfo } from '@tabletop/doppelkopf'
import type { HydratedDoppelkopfGameState, DoppelkopfProjectedState } from '@tabletop/doppelkopf'
import coverImg from '$lib/images/cover.webp'

export const UiDefinition: GameUiDefinition<DoppelkopfProjectedState, HydratedDoppelkopfGameState> =
    {
        info: {
            ...DoppelkopfInfo,
            thumbnailUrl: coverImg,
            clientCapabilities: gameClientCapabilities()
        },
        runtime: async () => {
            return (await import('./runtime.js')).DoppelkopfUiRuntime
        }
    }
