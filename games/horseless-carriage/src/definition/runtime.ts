import { DefaultStateLogger, Visibility, type GameRuntime } from '@tabletop/common'
import {
    HorselessGameState,
    HorselessGameStateValidator,
    type HorselessProjectedState,
    type HydratedHorselessGameState
} from '../model/gameState.js'
import { BuildingPolicies } from '../actions/building.js'
import { HorselessActionSchemas } from './actionSchemas.js'
import { HorselessApiActions } from './apiActions.js'
import { HorselessColors } from './colors.js'
import { HorselessExploration } from './exploration.js'
import { HorselessHydrator } from './hydrator.js'
import { HorselessInitializer } from './initializer.js'
import { HorselessProgression } from './progression.js'
import { HorselessScoring } from './scoring.js'
import { HorselessStateHandlers } from './stateHandlers.js'

export const HorselessRuntime = {
    randomnessVersion: 1,
    initializer: new HorselessInitializer(),
    canonicalStateValidator: HorselessGameStateValidator,
    hydrator: new HorselessHydrator(),
    stateHandlers: HorselessStateHandlers,
    apiActions: HorselessApiActions,
    playerColors: HorselessColors,
    progression: new HorselessProgression(),
    exploration: new HorselessExploration(),
    scoring: new HorselessScoring(),
    stateLogger: new DefaultStateLogger(),
    visibility: {
        state: Visibility.createProjector(HorselessGameState),
        actions: Visibility.createActionProjector(HorselessActionSchemas, {
            policies: BuildingPolicies
        })
    }
} satisfies GameRuntime<HorselessProjectedState, HydratedHorselessGameState>
