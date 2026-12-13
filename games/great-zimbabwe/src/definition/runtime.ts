import { DefaultStateLogger, type GameRuntime } from '@tabletop/common'
import {
    ZimbabweGameStateValidator,
    type HydratedZimbabweGameState,
    type ZimbabweGameState
} from '../model/gameState.js'
import { ZimbabweApiActions } from './apiActions.js'
import { ZimbabweColors } from './colors.js'
import { ZimbabweGameExploration } from './exploration.js'
import { ZimbabweHydrator } from './hydrator.js'
import { ZimbabweGameInitializer } from './initializer.js'
import { ZimbabweProgression } from './progression.js'
import { ZimbabweScoring } from './scoring.js'
import { ZimbabweStateHandlers } from './stateHandlers.js'

export const ZimbabweRuntime = {
    randomnessVersion: 1,
    exploration: new ZimbabweGameExploration(),
    initializer: new ZimbabweGameInitializer(),
    canonicalStateValidator: ZimbabweGameStateValidator,
    hydrator: new ZimbabweHydrator(),
    stateHandlers: ZimbabweStateHandlers,
    apiActions: ZimbabweApiActions,
    playerColors: ZimbabweColors,
    scoring: new ZimbabweScoring(),
    progression: new ZimbabweProgression(),
    stateLogger: new DefaultStateLogger()
} satisfies GameRuntime<ZimbabweGameState, HydratedZimbabweGameState>
