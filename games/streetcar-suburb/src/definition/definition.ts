import { defineGame } from '@tabletop/common'
import type { StreetcarGameState, HydratedStreetcarGameState } from '../model/gameState.js'
import { StreetcarInfo } from './info.js'
import { StreetcarRuntime } from './runtime.js'

export const Definition = defineGame<StreetcarGameState, HydratedStreetcarGameState>({
    info: StreetcarInfo,
    runtime: StreetcarRuntime
})
