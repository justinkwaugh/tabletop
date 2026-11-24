import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import { HydratedSkipAction, SkipAction, SkipReason, isSkipAction } from '../actions/skipAction.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { endTurn } from './flow.js'

type ConstructingAction = HydratedSkipAction

// A Construct Track card in play: with every railroad unable to build, the card does nothing.
export class ConstructingTrackStateHandler implements MachineStateHandler<
    ConstructingAction,
    HydratedPrairieGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): action is ConstructingAction {
        return isSkipAction(action)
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
        if (HydratedSkipAction.holds(state, SkipReason.NoRailroadCanBuild)) {
            context.addSystemAction(SkipAction, { playerId, reason: SkipReason.NoRailroadCanBuild })
        }
    }

    onAction(
        _action: ConstructingAction,
        context: MachineContext<HydratedPrairieGameState>
    ): MachineState {
        return endTurn(context.gameState)
    }
}
