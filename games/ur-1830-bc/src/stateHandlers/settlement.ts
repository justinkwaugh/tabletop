import type { HydratedAction } from '@tabletop/common'
import { HydratedDissolveBarahshum } from '../actions/development.js'
import {
    EndSettlement,
    HydratedBidPrimogeniture,
    HydratedBuyLand,
    HydratedEndSettlementTurn,
    HydratedPassSettlement,
    HydratedSellLand,
    HydratedUseDer,
    isEndSettlement
} from '../actions/settlement.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedUrGameState } from '../model/gameState.js'
import { settlementOver } from '../model/rounds.js'
import { UrStateHandler, type UrContext } from './handler.js'

export class SettlementStateHandler extends UrStateHandler {
    protected readonly accepts = [
        ActionType.BuyLand,
        ActionType.SellLand,
        ActionType.UseDer,
        ActionType.DissolveBarahshum,
        ActionType.BidPrimogeniture,
        ActionType.PassSettlement,
        ActionType.EndSettlementTurn,
        ActionType.EndSettlement
    ]

    protected override available(playerId: string, state: HydratedUrGameState) {
        const result: [ActionType, boolean][] = [
            [ActionType.BuyLand, HydratedBuyLand.canBuy(state, playerId)],
            [ActionType.SellLand, HydratedSellLand.canSell(state, playerId)],
            [ActionType.UseDer, HydratedUseDer.canUse(state, playerId)],
            [ActionType.DissolveBarahshum, HydratedDissolveBarahshum.canDissolve(state, playerId)],
            [ActionType.BidPrimogeniture, HydratedBidPrimogeniture.canBid(state, playerId)],
            [ActionType.PassSettlement, HydratedPassSettlement.canPass(state, playerId)],
            [ActionType.EndSettlementTurn, HydratedEndSettlementTurn.canEnd(state, playerId)]
        ]
        return result
    }

    // Order of play: turns go clockwise until all players pass in a row.
    enter(context: UrContext) {
        const state = context.gameState
        if (settlementOver(state)) {
            state.activePlayerIds = []
            context.addSystemAction(EndSettlement, {})
            return
        }
        const turn =
            state.turnManager.currentTurn() ??
            state.turnManager.startTurn(
                state.turnManager.nextPlayer(state.turnManager.lastPlayer()),
                state.actionCount
            )
        state.activePlayerIds = [turn.playerId]
    }

    onAction(action: HydratedAction, _context: UrContext): MachineState {
        return isEndSettlement(action) ? MachineState.PayingTribute : MachineState.Settlement
    }
}
