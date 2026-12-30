import { defineGame } from '@tabletop/common'
import type { CannesProjectedState, HydratedCannesGameState } from '../model/gameState.js'
import { CannesInfo } from './info.js'
import { CannesRuntime } from './runtime.js'

export const Definition = defineGame<CannesProjectedState, HydratedCannesGameState>({
    info: CannesInfo,
    runtime: CannesRuntime
})
