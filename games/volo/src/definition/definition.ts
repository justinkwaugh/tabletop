import { defineGame } from '@tabletop/common'
import type { HydratedVoloGameState, VoloGameState } from '../model/gameState.js'
import { VoloInfo } from './info.js'
import { VoloRuntime } from './runtime.js'

export const Definition = defineGame<VoloGameState, HydratedVoloGameState>({
    info: VoloInfo,
    runtime: VoloRuntime
})
