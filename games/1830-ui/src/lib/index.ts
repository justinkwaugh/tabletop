import thumbnailUrl from './images/cover.webp'
import { EighteenThirtyInfo } from '@tabletop/1830'
import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import type { EighteenThirtyState, HydratedEighteenThirtyState } from '@tabletop/1830'

export const UiDefinition: GameUiDefinition<EighteenThirtyState, HydratedEighteenThirtyState> = {
    info: {
        ...EighteenThirtyInfo,
        thumbnailUrl,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => (await import('./runtime.js')).UiRuntime
}
