import {
    MachineContext,
    assertExists,
    type HydratedAction,
    type MachineStateHandler
} from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedOpenWabash, OpenWabash, isOpenWabash } from '../actions/openWabash.js'
import {
    HydratedPayChicagoDividend,
    PayChicagoDividend,
    isPayChicagoDividend
} from '../actions/payChicagoDividend.js'
import {
    HydratedPayGeneralDividends,
    PayGeneralDividends,
    isPayGeneralDividends
} from '../actions/payGeneralDividends.js'
import { TurnEvent, nextTurnEvent } from '../model/events.js'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { afterDecision } from './flow.js'

type EventAction = HydratedPayChicagoDividend | HydratedOpenWabash | HydratedPayGeneralDividends

// Turn: the events after a Decision resolve here, one system action each, in the order
// nextTurnEvent gives.
export class ResolvingEventsStateHandler implements MachineStateHandler<
    EventAction,
    HydratedWabashGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedWabashGameState>
    ): action is EventAction {
        return isPayChicagoDividend(action) || isOpenWabash(action) || isPayGeneralDividends(action)
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedWabashGameState>
    ): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedWabashGameState>) {
        const state = context.gameState
        const event = nextTurnEvent(state)
        assertExists(event, 'Events resolve only when one is due')
        state.activePlayerIds = []
        switch (event) {
            case TurnEvent.ChicagoDividend:
                context.addSystemAction(PayChicagoDividend, {})
                return
            case TurnEvent.WabashOpening:
                context.addSystemAction(OpenWabash, {})
                return
            case TurnEvent.GeneralDividends:
                context.addSystemAction(PayGeneralDividends, {})
                return
        }
    }

    // The Wabash: its share is auctioned at once; after the sale play goes on as after any
    // Decision. End of the game: it ends only when General Dividends find an end condition.
    onAction(action: EventAction, context: MachineContext<HydratedWabashGameState>): MachineState {
        if (isOpenWabash(action)) {
            return MachineState.ShareBidding
        }
        if (isPayGeneralDividends(action)) {
            const dividends = action.metadata
            assertExists(dividends, 'General Dividends record their end check')
            if (dividends.endConditions.length > 0) {
                return MachineState.EndOfGame
            }
        }
        return afterDecision(context.gameState)
    }
}
