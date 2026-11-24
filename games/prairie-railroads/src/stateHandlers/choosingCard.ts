import {
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assertExists
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { DrawCard, HydratedDrawCard, isDrawCard } from '../actions/drawCard.js'
import { HydratedPlayCard, PlayCard, isPlayCard } from '../actions/playCard.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'

type ChoosingCardAction = HydratedPlayCard | HydratedDrawCard

const CARRIED_OUT_IN: Record<CardKind, MachineState> = {
    [CardKind.ConstructTrack]: MachineState.ConstructingTrack,
    [CardKind.OfferStock]: MachineState.OfferingStock,
    [CardKind.PayDividends]: MachineState.PayingDividends
}

// The turn player plays a card of their own or draws one. With a single choice, such as one
// kind of card left and an empty Draw deck, the game makes it.
export class ChoosingCardStateHandler implements MachineStateHandler<
    ChoosingCardAction,
    HydratedPrairieGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): action is ChoosingCardAction {
        return isPlayCard(action) || isDrawCard(action)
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
        if (!state.turnManager.currentTurn()) {
            state.turnManager.startNextTurn(state.actionCount)
        }
        const playerId = state.turnPlayerId()
        state.activePlayerIds = [playerId]
        const kinds = state.heldCardKinds(playerId)
        const canDraw = !state.drawDeck.isEmpty()
        if (kinds.length === 1 && !canDraw) {
            context.addSystemAction(PlayCard, { playerId, kind: kinds[0] })
        } else if (kinds.length === 0 && canDraw) {
            context.addSystemAction(DrawCard, { playerId })
        }
    }

    onAction(
        _action: ChoosingCardAction,
        context: MachineContext<HydratedPrairieGameState>
    ): MachineState {
        const card = context.gameState.cardInPlay
        assertExists(card, 'A card is in play once chosen')
        return CARRIED_OUT_IN[card.kind]
    }
}
