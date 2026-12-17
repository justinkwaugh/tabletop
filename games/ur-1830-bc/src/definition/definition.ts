import { defineGame } from '@tabletop/common'
import type { HydratedUrGameState, UrGameState } from '../model/gameState.js'
import { UrInfo } from './info.js'
import { UrRuntime } from './runtime.js'

export const Definition = defineGame<UrGameState, HydratedUrGameState>({
    info: UrInfo,
    runtime: UrRuntime
})
