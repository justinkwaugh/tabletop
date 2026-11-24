import { defineGame } from '@tabletop/common'
import type { HydratedPrairieGameState, PrairieProjectedState } from '../model/gameState.js'
import { PrairieInfo } from './info.js'
import { PrairieRuntime } from './runtime.js'

export const Definition = defineGame<PrairieProjectedState, HydratedPrairieGameState>({
    info: PrairieInfo,
    runtime: PrairieRuntime
})
