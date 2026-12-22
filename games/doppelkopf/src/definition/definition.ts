import { defineGame } from '@tabletop/common'
import type { HydratedDoppelkopfGameState, DoppelkopfProjectedState } from '../model/gameState.js'
import { DoppelkopfInfo } from './info.js'
import { DoppelkopfRuntime } from './runtime.js'

export const Definition = defineGame<DoppelkopfProjectedState, HydratedDoppelkopfGameState>({
    info: DoppelkopfInfo,
    runtime: DoppelkopfRuntime
})
