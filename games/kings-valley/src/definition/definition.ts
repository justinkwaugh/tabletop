import { defineGame } from '@tabletop/common'
import type { KingsValleyGameState, HydratedKingsValleyGameState } from '../model/gameState.js'
import { KingsValleyInfo } from './info.js'
import { KingsValleyRuntime } from './runtime.js'

export const Definition = defineGame<KingsValleyGameState, HydratedKingsValleyGameState>({
    info: KingsValleyInfo,
    runtime: KingsValleyRuntime
})
