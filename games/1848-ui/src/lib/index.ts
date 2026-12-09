import { Info1848 } from '@tabletop/1848'
import type { HydratedState1848, State1848 } from '@tabletop/1848'
import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import thumbnailUrl from './images/cover.webp'

export const UiDefinition: GameUiDefinition<State1848, HydratedState1848> = {
    info: {
        ...Info1848,
        thumbnailUrl,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => (await import('./runtime.js')).UiRuntime
}
