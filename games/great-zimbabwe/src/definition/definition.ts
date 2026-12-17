import { defineGame } from '@tabletop/common'
import type { HydratedZimbabweGameState, ZimbabweGameState } from '../model/gameState.js'
import { ZimbabweInfo } from './info.js'
import { ZimbabweRuntime } from './runtime.js'

export const Definition = defineGame<ZimbabweGameState, HydratedZimbabweGameState>({
    info: ZimbabweInfo,
    runtime: ZimbabweRuntime
})
