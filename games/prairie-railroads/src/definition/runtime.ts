import { DefaultStateLogger, type GameRuntime } from '@tabletop/common'
import {
    PrairieGameStateValidator,
    type HydratedPrairieGameState,
    type PrairieGameState
} from '../model/gameState.js'
import { PrairieApiActions } from './apiActions.js'
import { PrairieColors } from './colors.js'
import { PrairieHydrator } from './hydrator.js'
import { PrairieGameInitializer } from './initializer.js'
import { PrairieScoring } from './scoring.js'
import { PrairieStateHandlers } from './stateHandlers.js'

export const PrairieRuntime = {
    randomnessVersion: 1,
    initializer: new PrairieGameInitializer(),
    canonicalStateValidator: PrairieGameStateValidator,
    hydrator: new PrairieHydrator(),
    stateHandlers: PrairieStateHandlers,
    apiActions: PrairieApiActions,
    playerColors: PrairieColors,
    scoring: new PrairieScoring(),
    stateLogger: new DefaultStateLogger()
} satisfies GameRuntime<PrairieGameState, HydratedPrairieGameState>
