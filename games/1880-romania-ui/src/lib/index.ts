import { InfoRomania } from '@tabletop/1880-romania'
import type { HydratedStateRomania, StateRomania } from '@tabletop/1880-romania'
import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import thumbnailUrl from './images/cover.webp'

export const UiDefinition: GameUiDefinition<StateRomania, HydratedStateRomania> = {
    info: {
        ...InfoRomania,
        thumbnailUrl,
        clientCapabilities: gameClientCapabilities({ replay: true })
    },
    runtime: async () => (await import('./runtime.js')).UiRuntime
}
