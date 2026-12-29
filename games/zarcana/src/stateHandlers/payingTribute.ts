import {
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assertExists
} from '@tabletop/common'
import { HydratedPayTribute, isPayTribute } from '../actions/payTribute.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedZarcanaGameState } from '../model/gameState.js'
import { afterOption } from './flow.js'

// The colour the Emperor attacked chooses which of its cards to hand over.
export class PayingTributeStateHandler implements MachineStateHandler<
    HydratedPayTribute,
    HydratedZarcanaGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedZarcanaGameState>
    ): action is HydratedPayTribute {
        return isPayTribute(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedZarcanaGameState>
    ): ActionType[] {
        return context.gameState.activePlayerIds.includes(playerId) ? [ActionType.PayTribute] : []
    }

    enter(context: MachineContext<HydratedZarcanaGameState>) {
        const { gameState: state } = context
        const tribute = state.tribute
        assertExists(tribute, 'A tribute is owed')
        state.activePlayerIds = [state.faction(tribute.fromId).playerId]
    }

    onAction(
        _action: HydratedPayTribute,
        context: MachineContext<HydratedZarcanaGameState>
    ): MachineState {
        return afterOption(context.gameState, context)
    }
}
