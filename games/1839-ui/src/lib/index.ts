import { Info1839 } from '@tabletop/1839'
import type { HydratedState1839, State1839 } from '@tabletop/1839'
import {
    gameClientCapabilities,
    type GameUiDefinition
} from '@tabletop/frontend-components/definition/gameUiDefinition'
import thumbnailUrl from './images/cover.webp'

export const UiDefinition: GameUiDefinition<State1839, HydratedState1839> = {
    info: { ...Info1839, thumbnailUrl, clientCapabilities: gameClientCapabilities() },
    runtime: async () => (await import('./runtime.js')).UiRuntime
}
