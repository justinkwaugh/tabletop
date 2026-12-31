import {
    ActionSource,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { awaitBids } from '@tabletop/card-territory'
import { HydratedBid, isBid } from '../actions/bid.js'
import { HydratedRevealBids, isRevealBids, RevealBids } from '../actions/revealBids.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedZarcanaGameState } from '../model/gameState.js'
import { beginTurn } from './flow.js'

type BiddingAction = HydratedBid | HydratedRevealBids

// Every bidder holds out a card or holds back at once; when the last has chosen, the bids are
// shown. A bidder with no cards left holds back without being asked.
export class BiddingStateHandler implements MachineStateHandler<
    BiddingAction,
    HydratedZarcanaGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedZarcanaGameState>
    ): action is BiddingAction {
        // Only the game turns the bids up: a player sending this would see the bids laid so far
        return isBid(action) || (isRevealBids(action) && action.source === ActionSource.System)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedZarcanaGameState>
    ): ActionType[] {
        const { gameState: state } = context
        const faction = state.factionOf(playerId)
        return state.bidderIds.includes(playerId) && faction.hasBid !== true ? [ActionType.Bid] : []
    }

    enter(context: MachineContext<HydratedZarcanaGameState>) {
        const { gameState: state } = context
        const bidders = state.bidderIds.map((playerId) => state.factionOf(playerId))
        for (const bidder of bidders) if (bidder.handCount === 0) bidder.sealBid()
        if (!awaitBids(state, bidders)) {
            context.addSystemAction(RevealBids, { revealsInfo: true })
        }
    }

    onAction(
        action: BiddingAction,
        context: MachineContext<HydratedZarcanaGameState>
    ): MachineState {
        const { gameState: state } = context
        if (isBid(action)) return MachineState.Bidding
        const [first] = action.metadata?.seats ?? []
        return first === undefined ? MachineState.Bidding : beginTurn(state, first)
    }
}
