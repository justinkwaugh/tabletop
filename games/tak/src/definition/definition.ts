import { defineGame } from '@tabletop/common'
import type { HydratedTakGameState, TakGameState } from '../model/gameState.js'
import { TakInfo } from './info.js'
import { TakRuntime } from './runtime.js'

export const Definition = defineGame<TakGameState, HydratedTakGameState>({
    info: TakInfo,
    runtime: TakRuntime
})
