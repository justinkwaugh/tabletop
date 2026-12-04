import {
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assertExists
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { BuildTrack, HydratedBuildTrack, isBuildTrack } from '../actions/buildTrack.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { openNextInitialOffering } from './flow.js'

// The new owner of an initial share builds the railroad's free first segment; with only one
// segment open, the game builds it.
export class FreeBuildStateHandler implements MachineStateHandler<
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
        const state = context.gameState
        const due = state.freeBuild
        assertExists(due, 'A free build is due on entering the free build')
        state.activePlayerIds = [due.playerId]
        const links = state.freeFirstLinks(due.railroadId)
        if (links.length === 1) {
            context.addSystemAction(BuildTrack, {
                playerId: due.playerId,
                railroadId: due.railroadId,
                linkIds: links
            })
        }
    }

    onAction(
        action: HydratedBuildTrack,
        context: MachineContext<HydratedPrairieGameState>
    ): MachineState {
        return openNextInitialOffering(context.gameState, action.playerId)
    }
}
