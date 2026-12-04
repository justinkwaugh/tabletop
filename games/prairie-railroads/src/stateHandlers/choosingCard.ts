import {
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { DrawCard, HydratedDrawCard, isDrawCard } from '../actions/drawCard.js'
import { FinalPayoff, HydratedFinalPayoff, isFinalPayoff } from '../actions/finalPayoff.js'
import { HydratedPlayCard, PlayCard, isPlayCard } from '../actions/playCard.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { endGame } from './flow.js'

type ChoosingCardAction = HydratedPlayCard | HydratedDrawCard | HydratedFinalPayoff

const CARRIED_OUT_IN: Record<CardKind, MachineState> = {
    [CardKind.ConstructTrack]: MachineState.ConstructingTrack,
    [CardKind.OfferStock]: MachineState.OfferingStock,
    [CardKind.PayDividends]: MachineState.PayingDividends
}

// The turn player plays a card of their own or draws one. With a single choice, such as one
// kind of card left and an empty Draw deck, the game makes it. A player with no card and an
// empty Draw deck cannot take the turn, which ends the game with the final payoff.
export class ChoosingCardStateHandler implements MachineStateHandler<
    ChoosingCardAction,
    HydratedPrairieGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): action is ChoosingCardAction {
        return isPlayCard(action) || isDrawCard(action) || isFinalPayoff(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedPrairieGameState>
    ): ActionType[] {
        const state = context.gameState
        const available: [ActionType, boolean][] = [
            [ActionType.PlayCard, HydratedPlayCard.canPlay(state, playerId)],
            [ActionType.DrawCard, HydratedDrawCard.canDraw(state, playerId)]
        ]
        return available.filter(([, allowed]) => allowed).map(([type]) => type)
    }

    enter(context: MachineContext<HydratedPrairieGameState>) {
        const state = context.gameState
        assert(
            state.cardInPlay === undefined && state.auction === undefined,
            'No card is in play when a turn starts'
        )
        if (!state.turnManager.currentTurn()) {
            state.turnManager.startNextTurn(state.actionCount)
        }
        const playerId = state.turnPlayerId()
        state.activePlayerIds = [playerId]
        const kinds = state.heldCardKinds(playerId)
        const canDraw = !state.drawDeck.isEmpty()
        if (!state.canTakeTurn(playerId)) {
            context.addSystemAction(FinalPayoff, {})
        } else if (kinds.length === 1 && !canDraw) {
            context.addSystemAction(PlayCard, { playerId, kind: kinds[0] })
        } else if (kinds.length === 0 && canDraw) {
            context.addSystemAction(DrawCard, { playerId })
        }
    }

    onAction(
        action: ChoosingCardAction,
        context: MachineContext<HydratedPrairieGameState>
    ): MachineState {
        if (isFinalPayoff(action)) {
            return endGame(context.gameState)
        }
        const card = context.gameState.cardInPlay
        assertExists(card, 'A card is in play once chosen')
        return CARRIED_OUT_IN[card.kind]
    }
}
