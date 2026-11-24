import {
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assertExists
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import { HydratedBuildTrack, isBuildTrack } from '../actions/buildTrack.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { addSoleBuild } from './constructingTrack.js'
import { endTurn } from './flow.js'

// The controller the card's player chose builds with the railroad, in any style the card
// allows; the card's player's turn then ends.
export class DelegatedBuildStateHandler implements MachineStateHandler<
    HydratedBuildTrack,
    HydratedPrairieGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): action is HydratedBuildTrack {
        return isBuildTrack(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedPrairieGameState>
    ): ActionType[] {
        return HydratedBuildTrack.canBuild(context.gameState, playerId)
            ? [ActionType.BuildTrack]
            : []
    }

    enter(context: MachineContext<HydratedPrairieGameState>) {
        const delegation = context.gameState.delegation
        assertExists(delegation, 'A delegated build has a builder')
        context.gameState.activePlayerIds = [delegation.builderId]
        addSoleBuild(context, delegation.builderId)
    }

    onAction(
        _action: HydratedBuildTrack,
        context: MachineContext<HydratedPrairieGameState>
    ): MachineState {
        return endTurn(context.gameState)
    }
}
