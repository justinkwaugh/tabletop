import { defineGame } from '@tabletop/common'
import type { AntiquityProjectedState, HydratedAntiquityGameState } from '../model/gameState.js'
import { AntiquityInfo } from './info.js'
import { AntiquityRuntime } from './runtime.js'

export const Definition = defineGame<AntiquityProjectedState, HydratedAntiquityGameState>({
    info: AntiquityInfo,
    runtime: AntiquityRuntime
})
