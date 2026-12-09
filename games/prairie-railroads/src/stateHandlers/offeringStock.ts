import {
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedOfferShare, OfferShare, isOfferShare } from '../actions/offerShare.js'
import { HydratedSkipAction, SkipAction, SkipReason, isSkipAction } from '../actions/skipAction.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { afterSale, endTurn } from './flow.js'

type OfferingAction = HydratedOfferShare | HydratedSkipAction

// An Offer Stock card in play. The card's player names the share to auction; the game names
// it when only one share can be offered. A personal card with nothing to offer, or a drawn
// one with no treasury share anywhere, is used and ends the turn.
export class OfferingStockStateHandler implements MachineStateHandler<
    OfferingAction,
    HydratedPrairieGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): action is OfferingAction {
        return isOfferShare(action) || isSkipAction(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedPrairieGameState>
    ): ActionType[] {
        return HydratedOfferShare.canOffer(context.gameState, playerId)
            ? [ActionType.OfferShare]
            : []
    }

    enter(context: MachineContext<HydratedPrairieGameState>) {
        const state = context.gameState
        const card = state.cardInPlay
        assertExists(card, 'An Offer Stock is in play on entering the offer')
        assert(card.kind === CardKind.OfferStock, 'An Offer Stock is in play on entering the offer')
        assert(state.auction === undefined, 'No auction runs before the share is named')
        const playerId = state.turnPlayerId()
        state.activePlayerIds = [playerId]
        const reason = card.drawn ? SkipReason.NoUnsoldShare : SkipReason.NothingToOffer
        const offers = state.shareOffers(playerId)
        if (HydratedSkipAction.holds(state, reason)) {
            context.addSystemAction(SkipAction, { playerId, reason })
        } else if (offers.length === 1) {
            context.addSystemAction(OfferShare, { playerId, ...offers[0] })
        }
    }

    onAction(
        action: OfferingAction,
        context: MachineContext<HydratedPrairieGameState>
    ): MachineState {
        const state = context.gameState
        if (isSkipAction(action)) {
            return endTurn(state)
        }
        const sale = action.metadata?.sale
        return sale ? afterSale(state, sale) : MachineState.Bidding
    }
}
