import { defineGame } from '@tabletop/common'
import type { HydratedPaxGameState, PaxProjectedState } from '../model/gameState.js'
import { PaxInfo } from './info.js'
import { PaxRuntime } from './runtime.js'

export const Definition = defineGame<PaxProjectedState, HydratedPaxGameState>({
    info: PaxInfo,
    runtime: PaxRuntime
})
