import { assertExists, type HydratedAction } from '@tabletop/common'
import {
    EndPassRound,
    GrantPrimogeniture,
    HydratedAcquireNation,
    HydratedBidForNation,
    HydratedOfferForNation,
    SettleNation,
    isGrantPrimogeniture,
    isSettleNation
} from '../actions/nations.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedUrGameState } from '../model/gameState.js'
import { divisionOf, nationBidding, treatyNationId } from '../model/nations.js'
import { UrStateHandler, type UrContext } from './handler.js'

export class DividingNationsStateHandler extends UrStateHandler {
    protected readonly accepts = [
        ActionType.AcquireNation,
        ActionType.OfferForNation,
        ActionType.PassNations,
        ActionType.SettleNation,
        ActionType.EndPassRound,
        ActionType.GrantPrimogeniture
    ]

    protected override available(playerId: string, state: HydratedUrGameState) {
        const turn = state.turnManager.currentTurn()?.playerId === playerId
        const result: [ActionType, boolean][] = [
            [ActionType.AcquireNation, HydratedAcquireNation.canAcquire(state, playerId)],
            [ActionType.OfferForNation, HydratedOfferForNation.canOffer(state, playerId)],
            [ActionType.PassNations, turn]
        ]
        return result
    }

    // Dividing the independent nations: offers on the treaty nation are settled before the
    // next player's turn starts.
    enter(context: UrContext) {
        const state = context.gameState
        const treatyId = treatyNationId(state)
        if (treatyId === undefined) {
            state.activePlayerIds = []
            context.addSystemAction(GrantPrimogeniture, {})
            return
        }
        if (state.nation(treatyId).offers.length > 0) {
            state.activePlayerIds = []
            context.addSystemAction(SettleNation, {})
            return
        }
        if (divisionOf(state).passesInRow >= state.players.length) {
            state.activePlayerIds = []
            context.addSystemAction(EndPassRound, {})
            return
        }
        let turn = state.turnManager.currentTurn()
        if (!turn) {
            const playerId = state.turnManager.nextPlayer(state.turnManager.lastPlayer())
            turn = state.turnManager.startTurn(playerId, state.actionCount)
        }
        state.activePlayerIds = [turn.playerId]
    }

    onAction(action: HydratedAction, context: UrContext): MachineState {
        if (isGrantPrimogeniture(action)) return MachineState.Settlement
        if (isSettleNation(action) && context.gameState.division?.auction) {
            return MachineState.NationAuction
        }
        return MachineState.DividingNations
    }
}

export class NationAuctionStateHandler extends UrStateHandler {
    protected readonly accepts = [
        ActionType.BidForNation,
        ActionType.DeclineNation,
        ActionType.SettleNation
    ]

    protected override available(playerId: string, state: HydratedUrGameState) {
        const bidding = state.division?.auction ? nationBidding(state) : undefined
        const result: [ActionType, boolean][] = [
            [ActionType.BidForNation, HydratedBidForNation.canBid(state, playerId)],
            [ActionType.DeclineNation, bidding?.currentBidderId === playerId]
        ]
        return result
    }

    enter(context: UrContext) {
        const state = context.gameState
        const bidding = nationBidding(state)
        if (bidding.winner) {
            state.activePlayerIds = []
            context.addSystemAction(SettleNation, {})
            return
        }
        const bidderId = bidding.currentBidderId
        assertExists(bidderId, 'An open auction has a bidder')
        state.activePlayerIds = [bidderId]
    }

    onAction(action: HydratedAction, _context: UrContext): MachineState {
        return isSettleNation(action) ? MachineState.DividingNations : MachineState.NationAuction
    }
}
