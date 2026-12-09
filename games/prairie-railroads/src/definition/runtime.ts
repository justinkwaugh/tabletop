import { DefaultStateLogger, Visibility, type GameRuntime } from '@tabletop/common'
import {
    PrairieGameState,
    PrairieGameStateValidator,
    type HydratedPrairieGameState,
    type PrairieProjectedState
} from '../model/gameState.js'
import { PrairieActionSchemas } from './actionSchemas.js'
import { PrairieApiActions } from './apiActions.js'
import { PrairieColors } from './colors.js'
import { PrairieGameExploration } from './gameExploration.js'
import { PrairieHydrator } from './hydrator.js'
import { PrairieGameInitializer } from './initializer.js'
import { PrairieScoring } from './scoring.js'
import { PrairieStateHandlers } from './stateHandlers.js'

export const PrairieRuntime = {
    randomnessVersion: 1,
    initializer: new PrairieGameInitializer(),
    exploration: new PrairieGameExploration(),
    canonicalStateValidator: PrairieGameStateValidator,
    hydrator: new PrairieHydrator(),
    stateHandlers: PrairieStateHandlers,
    apiActions: PrairieApiActions,
    playerColors: PrairieColors,
    scoring: new PrairieScoring(),
    stateLogger: new DefaultStateLogger(),
    visibility: {
        state: Visibility.createProjector(PrairieGameState),
        actions: Visibility.createActionProjector(PrairieActionSchemas)
    }
} satisfies GameRuntime<PrairieProjectedState, HydratedPrairieGameState>
