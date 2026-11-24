import {
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assert
} from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import { FinalPayoff, HydratedFinalPayoff, isFinalPayoff } from '../actions/finalPayoff.js'
import { HydratedPayDividends, PayDividends, isPayDividends } from '../actions/payDividends.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { endGame, endTurn } from './flow.js'

type PayingAction = HydratedPayDividends | HydratedFinalPayoff

// A Pay Dividends card in play, personal or drawn, pays its dividend and ends the turn; the
// eighth pays the final payoff instead and ends the game.
export class PayingDividendsStateHandler implements MachineStateHandler<
    PayingAction,
    HydratedPrairieGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): action is PayingAction {
        return isPayDividends(action) || isFinalPayoff(action)
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedPrairieGameState>
    ): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedPrairieGameState>) {
        const state = context.gameState
        assert(
            state.cardInPlay?.kind === CardKind.PayDividends,
            'A Pay Dividends card is in play on entering the dividends'
        )
        state.activePlayerIds = []
        context.addSystemAction(state.isFinalPayoffNext() ? FinalPayoff : PayDividends, {})
    }

    onAction(
        action: PayingAction,
        context: MachineContext<HydratedPrairieGameState>
    ): MachineState {
        return isFinalPayoff(action) ? endGame(context.gameState) : endTurn(context.gameState)
    }
}
