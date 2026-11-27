import { DefaultStateLogger, type GameRuntime } from '@tabletop/common'
import {
    WabashGameStateValidator,
    type HydratedWabashGameState,
    type WabashGameState
} from '../model/gameState.js'
import { WabashApiActions } from './apiActions.js'
import { WabashColors } from './colors.js'
import { WabashHydrator } from './hydrator.js'
import { WabashGameInitializer } from './initializer.js'
import { WabashProgression } from './progression.js'
import { WabashScoring } from './scoring.js'
import { WabashStateHandlers } from './stateHandlers.js'

export const WabashRuntime = {
    randomnessVersion: 1,
    initializer: new WabashGameInitializer(),
    canonicalStateValidator: WabashGameStateValidator,
    hydrator: new WabashHydrator(),
    stateHandlers: WabashStateHandlers,
    apiActions: WabashApiActions,
    playerColors: WabashColors,
    scoring: new WabashScoring(),
    progression: new WabashProgression(),
    stateLogger: new DefaultStateLogger()
} satisfies GameRuntime<WabashGameState, HydratedWabashGameState>
