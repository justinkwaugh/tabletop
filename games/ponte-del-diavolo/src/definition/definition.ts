import { defineGame } from '@tabletop/common'
import type { HydratedPonteGameState, PonteGameState } from '../model/gameState.js'
import { PonteInfo } from './info.js'
import { PonteRuntime } from './runtime.js'

export const Definition = defineGame<PonteGameState, HydratedPonteGameState>({
    info: PonteInfo,
    runtime: PonteRuntime
})
