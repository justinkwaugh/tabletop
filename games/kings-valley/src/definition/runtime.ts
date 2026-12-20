import { DefaultStateLogger, type GameRuntime } from '@tabletop/common'
import {
    KingsValleyGameStateValidator,
    type HydratedKingsValleyGameState,
    type KingsValleyGameState
} from '../model/gameState.js'
import { KingsValleyHydrator } from './hydrator.js'
import { KingsValleyGameInitializer } from './initializer.js'
import { KingsValleyApiActions } from './apiActions.js'
import { KingsValleyStateHandlers } from './stateHandlers.js'
import { KingsValleyColors } from './colors.js'
import { KingsValleyScoring } from './scoring.js'
import { KingsValleyProgression } from './progression.js'

export const KingsValleyRuntime: GameRuntime<KingsValleyGameState, HydratedKingsValleyGameState> = {
    randomnessVersion: 1,
    initializer: new KingsValleyGameInitializer(),
    canonicalStateValidator: KingsValleyGameStateValidator,
    hydrator: new KingsValleyHydrator(),
    stateHandlers: KingsValleyStateHandlers,
    apiActions: KingsValleyApiActions,
    playerColors: KingsValleyColors,
    stateLogger: new DefaultStateLogger(),
    scoring: new KingsValleyScoring(),
    progression: new KingsValleyProgression()
}
