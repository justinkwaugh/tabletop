import {
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assertExists
} from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import {
    type BuildAction,
    addSoleBuild,
    buildActionsFor,
    isBuildAction
} from './constructingTrack.js'
import { endTurn } from './flow.js'

// The controller the card's player chose builds with the railroad, in any style the card
// allows; the card's player's turn then ends.
export class DelegatedBuildStateHandler implements MachineStateHandler<
    BuildAction,
    HydratedPrairieGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): action is BuildAction {
        return isBuildAction(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedPrairieGameState>
    ): ActionType[] {
        return buildActionsFor(context.gameState, playerId)
    }

    enter(context: MachineContext<HydratedPrairieGameState>) {
        const delegation = context.gameState.delegation
        assertExists(delegation, 'A delegated build has a builder')
        context.gameState.activePlayerIds = [delegation.builderId]
        addSoleBuild(context, delegation.builderId)
    }

    onAction(
        _action: BuildAction,
        context: MachineContext<HydratedPrairieGameState>
    ): MachineState {
        return endTurn(context.gameState)
    }
}
