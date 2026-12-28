import { defineGame } from '@tabletop/common'
import type {
    HydratedRoadsAndBoatsGameState,
    RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { RoadsAndBoatsInfo } from './info.js'
import { RoadsAndBoatsRuntime } from './runtime.js'

export const Definition = defineGame<RoadsAndBoatsProjectedState, HydratedRoadsAndBoatsGameState>({
    info: RoadsAndBoatsInfo,
    runtime: RoadsAndBoatsRuntime
})
