import { defineGame } from '@tabletop/common'
import type { AmazonsGameState, HydratedAmazonsGameState } from '../model/gameState.js'
import { AmazonsInfo } from './info.js'
import { AmazonsRuntime } from './runtime.js'

export const Definition = defineGame<AmazonsGameState, HydratedAmazonsGameState>({
    info: AmazonsInfo,
    runtime: AmazonsRuntime
})
