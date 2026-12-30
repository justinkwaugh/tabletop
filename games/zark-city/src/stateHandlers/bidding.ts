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
import { HydratedZarkCityGameState } from '../model/gameState.js'

type BiddingAction = HydratedBid | HydratedRevealBids

// Everyone bids a number card at once; when the last has, the bids are shown.
export class BiddingStateHandler implements MachineStateHandler<
    BiddingAction,
    HydratedZarkCityGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedZarkCityGameState>
    ): action is BiddingAction {
        // Only the game turns the bids up: a player sending this would see the bids laid so far
        return isBid(action) || (isRevealBids(action) && action.source === ActionSource.System)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedZarkCityGameState>
    ): ActionType[] {
        const { gameState: state } = context
        const faction = state.factionOf(playerId)
        return faction.hasBid === true ? [] : [ActionType.Bid]
    }

    enter(context: MachineContext<HydratedZarkCityGameState>) {
        const { gameState: state } = context
        if (!awaitBids(state, state.factions)) {
            context.addSystemAction(RevealBids, { revealsInfo: true })
        }
    }

    onAction(
        action: BiddingAction,
        _context: MachineContext<HydratedZarkCityGameState>
    ): MachineState {
        return isBid(action) ? MachineState.Bidding : MachineState.PlacingStarters
    }
}
