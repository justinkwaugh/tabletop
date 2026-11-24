import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedRollGrowth, RollGrowth, isRollGrowth } from '../actions/rollGrowth.js'
import { HydratedSkipAction, SkipAction, SkipReason, isSkipAction } from '../actions/skipAction.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { endTurn } from './flow.js'

type ConstructingAction = HydratedRollGrowth | HydratedSkipAction

// A Construct Track card in play. Growth is discovered first, even when no railroad can then
// build; with every railroad unable to build, the card does nothing more.
export class ConstructingTrackStateHandler implements MachineStateHandler<
    ConstructingAction,
    HydratedPrairieGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): action is ConstructingAction {
        return isRollGrowth(action) || isSkipAction(action)
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedPrairieGameState>
    ): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedPrairieGameState>) {
        const state = context.gameState
        const playerId = state.turnPlayerId()
        state.activePlayerIds = [playerId]
        if (state.growth === undefined) {
            context.addSystemAction(RollGrowth, { playerId })
        } else if (HydratedSkipAction.holds(state, SkipReason.NoRailroadCanBuild)) {
            context.addSystemAction(SkipAction, { playerId, reason: SkipReason.NoRailroadCanBuild })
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
        return endTurn(state)
    }
}
