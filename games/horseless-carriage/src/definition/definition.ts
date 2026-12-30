import { defineGame } from '@tabletop/common'
import type { HorselessProjectedState, HydratedHorselessGameState } from '../model/gameState.js'
import { HorselessInfo } from './info.js'
import { HorselessRuntime } from './runtime.js'

export const Definition = defineGame<HorselessProjectedState, HydratedHorselessGameState>({
    info: HorselessInfo,
    runtime: HorselessRuntime
})
