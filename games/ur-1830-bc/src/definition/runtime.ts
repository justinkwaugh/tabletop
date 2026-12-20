import { DefaultStateLogger, Visibility, type GameRuntime } from '@tabletop/common'
import { stopUndoneAutopass } from '../stateHandlers/settlement.js'
import { UrGameState, UrGameStateValidator, type HydratedUrGameState } from '../model/gameState.js'
import { UrActionSchemas } from './actionSchemas.js'
import { UrApiActions } from './apiActions.js'
import { UrColors } from './colors.js'
import { UrGameExploration } from './exploration.js'
import { UrHydrator } from './hydrator.js'
import { UrGameInitializer } from './initializer.js'
import { UrProgression } from './progression.js'
import { UrScoring } from './scoring.js'
import { UrStateHandlers } from './stateHandlers.js'

export const UrRuntime = {
    randomnessVersion: 1,
    exploration: new UrGameExploration(),
    initializer: new UrGameInitializer(),
    canonicalStateValidator: UrGameStateValidator,
    hydrator: new UrHydrator(),
    stateHandlers: UrStateHandlers,
    apiActions: UrApiActions,
    playerColors: UrColors,
    scoring: new UrScoring(),
    progression: new UrProgression(),
    stateLogger: new DefaultStateLogger(),
    stopUndoneDeclaration: stopUndoneAutopass,
    visibility: {
        state: Visibility.createProjector(UrGameState),
        actions: Visibility.createActionProjector(UrActionSchemas)
    }
} satisfies GameRuntime<UrGameState, HydratedUrGameState>
