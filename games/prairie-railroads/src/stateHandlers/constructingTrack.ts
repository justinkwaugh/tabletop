import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { BuildTrack, HydratedBuildTrack, isBuildTrack } from '../actions/buildTrack.js'
import { DelegateBuild, HydratedDelegateBuild, isDelegateBuild } from '../actions/delegateBuild.js'
import { HydratedRollGrowth, RollGrowth, isRollGrowth } from '../actions/rollGrowth.js'
import { HydratedSkipAction, SkipAction, SkipReason, isSkipAction } from '../actions/skipAction.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { endTurn } from './flow.js'

type ConstructingAction =
    HydratedRollGrowth | HydratedSkipAction | HydratedBuildTrack | HydratedDelegateBuild

// Schedules the build when it has only one possible answer.
export function addSoleBuild(context: MachineContext<HydratedPrairieGameState>, playerId: string) {
    const build = context.gameState.soleTrackBuild(playerId)
    if (build) {
        context.addSystemAction(BuildTrack, { playerId, ...build })
    }
}

// A Construct Track card in play. Growth is discovered first, even when no railroad can then
// build. A player who controls a railroad able to build builds with one of theirs; otherwise
// they hand the build to a railroad that can. With every railroad unable, the card does
// nothing more.
export class ConstructingTrackStateHandler implements MachineStateHandler<
    ConstructingAction,
    HydratedPrairieGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): action is ConstructingAction {
        return (
            isRollGrowth(action) ||
            isSkipAction(action) ||
            isBuildTrack(action) ||
            isDelegateBuild(action)
        )
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedPrairieGameState>
    ): ActionType[] {
        const state = context.gameState
        if (HydratedDelegateBuild.canDelegate(state, playerId)) {
            return [ActionType.DelegateBuild]
        }
        return state.turnPlayerId() === playerId && HydratedBuildTrack.canBuild(state, playerId)
            ? [ActionType.BuildTrack]
            : []
    }

    enter(context: MachineContext<HydratedPrairieGameState>) {
        const state = context.gameState
        const playerId = state.turnPlayerId()
        state.activePlayerIds = [playerId]
        if (state.growth === undefined) {
            context.addSystemAction(RollGrowth, { playerId })
        } else if (HydratedSkipAction.holds(state, SkipReason.NoRailroadCanBuild)) {
            context.addSystemAction(SkipAction, { playerId, reason: SkipReason.NoRailroadCanBuild })
        } else if (HydratedDelegateBuild.canDelegate(state, playerId)) {
            const delegations = state.delegations()
            if (delegations.length === 1) {
                context.addSystemAction(DelegateBuild, { playerId, ...delegations[0] })
            }
        } else {
            addSoleBuild(context, playerId)
        }
    }

    onAction(
        action: ConstructingAction,
        context: MachineContext<HydratedPrairieGameState>
    ): MachineState {
        const state = context.gameState
        if (isRollGrowth(action)) {
            return state.growth?.choiceOwed
                ? MachineState.ChoosingGrowth
                : MachineState.ConstructingTrack
        }
        if (isDelegateBuild(action)) {
            return MachineState.DelegatedBuild
        }
        return endTurn(state)
    }
}
