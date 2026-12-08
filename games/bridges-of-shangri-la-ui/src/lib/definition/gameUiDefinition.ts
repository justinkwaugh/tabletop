import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { BridgesInfo } from '@tabletop/bridges-of-shangri-la'
import type { BridgesGameState, HydratedBridgesGameState } from '@tabletop/bridges-of-shangri-la'
import coverImg from '$lib/images/bridges-cover.webp'

export const UiDefinition: GameUiDefinition<BridgesGameState, HydratedBridgesGameState> = {
    info: {
        ...BridgesInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities()
    },
    runtime: async () => {
        return (await import('./gameUiRuntime.js')).BridgesUiRuntime
    }
}
