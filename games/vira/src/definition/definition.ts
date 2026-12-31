import { defineGame } from '@tabletop/common'
import type { HydratedViraGameState, ViraProjectedState } from '../model/gameState.js'
import { ViraInfo } from './info.js'
import { ViraRuntime } from './runtime.js'

export const Definition = defineGame<ViraProjectedState, HydratedViraGameState>({
    info: ViraInfo,
    runtime: ViraRuntime
})
