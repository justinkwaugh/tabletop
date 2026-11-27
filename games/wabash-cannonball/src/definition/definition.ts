import { defineGame } from '@tabletop/common'
import type { HydratedWabashGameState, WabashGameState } from '../model/gameState.js'
import { WabashInfo } from './info.js'
import { WabashRuntime } from './runtime.js'

export const Definition = defineGame<WabashGameState, HydratedWabashGameState>({
    info: WabashInfo,
    runtime: WabashRuntime
})
