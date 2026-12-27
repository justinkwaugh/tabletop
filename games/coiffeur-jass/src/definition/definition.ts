import { defineGame } from '@tabletop/common'
import type {
    HydratedCoiffeurJassGameState,
    CoiffeurJassProjectedState
} from '../model/gameState.js'
import { CoiffeurJassInfo } from './info.js'
import { CoiffeurJassRuntime } from './runtime.js'

export const Definition = defineGame<CoiffeurJassProjectedState, HydratedCoiffeurJassGameState>({
    info: CoiffeurJassInfo,
    runtime: CoiffeurJassRuntime
})
