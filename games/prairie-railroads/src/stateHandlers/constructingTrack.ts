import {
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assert
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { BuildTrack, HydratedBuildTrack, isBuildTrack } from '../actions/buildTrack.js'
import {
    BuildWesternBuild,
    HydratedBuildWesternBuild,
    isBuildWesternBuild
} from '../actions/buildWesternBuild.js'
import { DelegateBuild, HydratedDelegateBuild, isDelegateBuild } from '../actions/delegateBuild.js'
import { HydratedRollGrowth, RollGrowth, isRollGrowth } from '../actions/rollGrowth.js'
import { HydratedSkipAction, SkipAction, SkipReason, isSkipAction } from '../actions/skipAction.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { endTurn } from './flow.js'

export type BuildAction = HydratedBuildTrack | HydratedBuildWesternBuild

type ConstructingAction =
    HydratedRollGrowth | HydratedSkipAction | BuildAction | HydratedDelegateBuild

export function isBuildAction(action: HydratedAction): action is BuildAction {
    return isBuildTrack(action) || isBuildWesternBuild(action)
}

// The builds open to the player: track, and a Western Build with a personal card.
export function buildActionsFor(state: HydratedPrairieGameState, playerId: string): ActionType[] {
    const available: [ActionType, boolean][] = [
        [ActionType.BuildTrack, HydratedBuildTrack.canBuild(state, playerId)],
        [
            ActionType.BuildWesternBuild,
            HydratedBuildWesternBuild.canBuildWesternBuild(state, playerId)
        ]
    ]
    return available.filter(([, allowed]) => allowed).map(([type]) => type)
}

// Schedules the build when it has only one possible answer.
export function addSoleBuild(context: MachineContext<HydratedPrairieGameState>, playerId: string) {
    const build = context.gameState.soleBuild(playerId)
    if (build === undefined) {
        return
    }
    if ('track' in build) {
        context.addSystemAction(BuildTrack, { playerId, ...build.track })
    } else {
        context.addSystemAction(BuildWesternBuild, { playerId, ...build.western })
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
            isBuildAction(action) ||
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
        return state.turnPlayerId() === playerId ? buildActionsFor(state, playerId) : []
    }

    enter(context: MachineContext<HydratedPrairieGameState>) {
        const state = context.gameState
        assert(
            state.cardInPlay?.kind === CardKind.ConstructTrack && state.delegation === undefined,
            'A Construct Track is in play on entering the build'
        )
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
