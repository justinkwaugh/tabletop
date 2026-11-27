import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import { WabashInfo } from '@tabletop/wabash-cannonball'
import type { HydratedWabashGameState, WabashGameState } from '@tabletop/wabash-cannonball'
import coverImg from '$lib/images/wabash_cannonball_cover.svg'

export const UiDefinition: GameUiDefinition<WabashGameState, HydratedWabashGameState> = {
    info: {
        ...WabashInfo,
        thumbnailUrl: coverImg,
        clientCapabilities: gameClientCapabilities()
    },
    runtime: async () => {
        return (await import('./runtime.js')).WabashUiRuntime
    }
}
