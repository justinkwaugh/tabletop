import { DefaultStateLogger, Visibility, type GameRuntime } from '@tabletop/common'
import {
    RoadsAndBoatsGameState,
    RoadsAndBoatsGameStateValidator,
    type HydratedRoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { RoadsAndBoatsActionSchemas } from './actionSchemas.js'
import { RoadsAndBoatsApiActions } from './apiActions.js'
import { RoadsAndBoatsColors } from './colors.js'
import { RoadsAndBoatsGameExploration } from './exploration.js'
import { RoadsAndBoatsHydrator } from './hydrator.js'
import { RoadsAndBoatsGameInitializer } from './initializer.js'
import { RoadsAndBoatsPlanning } from './planning.js'
import { RoadsAndBoatsProgression } from './progression.js'
import { RoadsAndBoatsScoring } from './scoring.js'
import { RoadsAndBoatsStateHandlers } from './stateHandlers.js'

export const RoadsAndBoatsRuntime = {
    randomnessVersion: 1,
    initializer: new RoadsAndBoatsGameInitializer(),
    canonicalStateValidator: RoadsAndBoatsGameStateValidator,
    hydrator: new RoadsAndBoatsHydrator(),
    stateHandlers: RoadsAndBoatsStateHandlers,
    apiActions: RoadsAndBoatsApiActions,
    playerColors: RoadsAndBoatsColors,
    progression: new RoadsAndBoatsProgression(),
    exploration: new RoadsAndBoatsGameExploration(),
    planning: new RoadsAndBoatsPlanning(),
    scoring: new RoadsAndBoatsScoring(),
    stateLogger: new DefaultStateLogger(),
    visibility: {
        state: Visibility.createProjector(RoadsAndBoatsGameState),
        actions: Visibility.createActionProjector(RoadsAndBoatsActionSchemas)
    }
} satisfies GameRuntime<RoadsAndBoatsProjectedState, HydratedRoadsAndBoatsGameState>
