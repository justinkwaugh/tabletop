import { DefaultStateLogger, Visibility, type GameRuntime } from '@tabletop/common'
import {
    type HydratedZarkCityGameState,
    ZarkCityGameState,
    ZarkCityGameStateValidator,
    type ZarkCityProjectedState
} from '../model/gameState.js'
import { ZarkCityActionSchemas } from './actionSchemas.js'
import { ZarkCityApiActions } from './apiActions.js'
import { ZarkCityColors } from './colors.js'
import { ZarkCityGameExploration } from './exploration.js'
import { ZarkCityHydrator } from './hydrator.js'
import { ZarkCityGameInitializer } from './initializer.js'
import { ZarkCityScoring } from './scoring.js'
import { ZarkCityStateHandlers } from './stateHandlers.js'

export const ZarkCityRuntime = {
    randomnessVersion: 1,
    exploration: new ZarkCityGameExploration(),
    initializer: new ZarkCityGameInitializer(),
    canonicalStateValidator: ZarkCityGameStateValidator,
    hydrator: new ZarkCityHydrator(),
    stateHandlers: ZarkCityStateHandlers,
    apiActions: ZarkCityApiActions,
    playerColors: ZarkCityColors,
    scoring: new ZarkCityScoring(),
    stateLogger: new DefaultStateLogger(),
    visibility: {
        state: Visibility.createProjector(ZarkCityGameState),
        actions: Visibility.createActionProjector(ZarkCityActionSchemas)
    }
} satisfies GameRuntime<ZarkCityProjectedState, HydratedZarkCityGameState>
