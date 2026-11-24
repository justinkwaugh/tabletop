import { defineGame } from '@tabletop/common'
import type { PrairieGameState, HydratedPrairieGameState } from '../model/gameState.js'
import { PrairieInfo } from './info.js'
import { PrairieRuntime } from './runtime.js'

export const Definition = defineGame<PrairieGameState, HydratedPrairieGameState>({
    info: PrairieInfo,
    runtime: PrairieRuntime
})
