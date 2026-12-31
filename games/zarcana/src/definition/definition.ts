import { defineGame } from '@tabletop/common'
import type { HydratedZarcanaGameState, ZarcanaProjectedState } from '../model/gameState.js'
import { ZarcanaInfo } from './info.js'
import { ZarcanaRuntime } from './runtime.js'

export const Definition = defineGame<ZarcanaProjectedState, HydratedZarcanaGameState>({
    info: ZarcanaInfo,
    runtime: ZarcanaRuntime
})
