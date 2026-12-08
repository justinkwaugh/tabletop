import {
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assertExists
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { AwardShare, HydratedAwardShare, isAwardShare } from '../actions/awardShare.js'
import { HydratedPassBid, isPassBid } from '../actions/passBid.js'
import { HydratedPlaceBid, isPlaceBid } from '../actions/placeBid.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { afterSale } from './flow.js'

type BiddingAction = HydratedPlaceBid | HydratedPassBid | HydratedAwardShare

// A share auction, initial or offered, runs until one bidder is left or nobody bids. An initial
// auction nobody can afford to bid in is over as it opens, and the game awards its share.
export class BiddingStateHandler implements MachineStateHandler<
    BiddingAction,
    HydratedPrairieGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): action is BiddingAction {
        return isPlaceBid(action) || isPassBid(action) || isAwardShare(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedPrairieGameState>
    ): ActionType[] {
        const state = context.gameState
        const available: [ActionType, boolean][] = [
            [ActionType.PlaceBid, HydratedPlaceBid.canBid(state, playerId)],
            [ActionType.PassBid, HydratedPassBid.canPass(state, playerId)]
        ]
        return available.filter(([, allowed]) => allowed).map(([type]) => type)
    }

    enter(context: MachineContext<HydratedPrairieGameState>) {
        const state = context.gameState
        if (HydratedAwardShare.isDue(state)) {
            const openerId = state.auction?.bidding.auctioneerId
            assertExists(openerId, 'An initial auction has an opener')
            state.activePlayerIds = [openerId]
            context.addSystemAction(AwardShare, { playerId: openerId })
            return
        }
        const bidderId = state.bidding().currentBidderId
        assertExists(bidderId, 'An auction in progress has a bidder to act')
        state.activePlayerIds = [bidderId]
    }

    onAction(
        action: BiddingAction,
        context: MachineContext<HydratedPrairieGameState>
    ): MachineState {
        const sale = action.metadata?.sale
        return sale ? afterSale(context.gameState, sale) : MachineState.Bidding
    }
}
