import { defineGame } from '@tabletop/common'
import type { HydratedZarkCityGameState, ZarkCityProjectedState } from '../model/gameState.js'
import { ZarkCityInfo } from './info.js'
import { ZarkCityRuntime } from './runtime.js'

export const Definition = defineGame<ZarkCityProjectedState, HydratedZarkCityGameState>({
    info: ZarkCityInfo,
    runtime: ZarkCityRuntime
})
