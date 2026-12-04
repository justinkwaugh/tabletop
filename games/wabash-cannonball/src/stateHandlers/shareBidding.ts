import {
    MachineContext,
    assertExists,
    type HydratedAction,
    type MachineStateHandler
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { AwardShare, HydratedAwardShare, isAwardShare } from '../actions/awardShare.js'
import { HydratedPassBid, isPassBid } from '../actions/passBid.js'
import { HydratedPlaceBid, isPlaceBid } from '../actions/placeBid.js'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { isShareAuctionOver } from '../model/shareAuction.js'
import { afterSale } from './flow.js'

type BiddingAction = HydratedPlaceBid | HydratedPassBid | HydratedAwardShare

export class ShareBiddingStateHandler implements MachineStateHandler<
    BiddingAction,
    HydratedWabashGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedWabashGameState>
    ): action is BiddingAction {
        return isPlaceBid(action) || isPassBid(action) || isAwardShare(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedWabashGameState>
    ): ActionType[] {
        const state = context.gameState
        const available: [ActionType, boolean][] = [
            [ActionType.PlaceBid, HydratedPlaceBid.canBid(state, playerId)],
            [ActionType.PassBid, HydratedPassBid.canPass(state, playerId)]
        ]
        return available.filter(([, allowed]) => allowed).map(([type]) => type)
    }

    enter(context: MachineContext<HydratedWabashGameState>) {
        const state = context.gameState
        if (isShareAuctionOver(state)) {
            state.activePlayerIds = []
            context.addSystemAction(AwardShare, {})
            return
        }
        const bidderId = state.bidding().currentBidderId
        assertExists(bidderId, 'An open share auction has a bidder')
        state.activePlayerIds = [bidderId]
    }

    onAction(
        action: BiddingAction,
        context: MachineContext<HydratedWabashGameState>
    ): MachineState {
        if (!isAwardShare(action)) {
            return MachineState.ShareBidding
        }
        const sale = action.metadata?.sale
        assertExists(sale, 'Awarding a share records its sale')
        return afterSale(context.gameState, sale)
    }
}
