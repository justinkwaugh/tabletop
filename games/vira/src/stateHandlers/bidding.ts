import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { HydratedBid, isBid } from '../actions/bid.js'
import { HydratedPass, isPass } from '../actions/pass.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedViraGameState } from '../model/gameState.js'
import { afterAuction } from './transitions.js'

type BiddingAction = HydratedBid | HydratedPass

export class BiddingStateHandler implements MachineStateHandler<
    BiddingAction,
    HydratedViraGameState
> {
    isValidAction(action: HydratedAction): action is BiddingAction {
        return isBid(action) || isPass(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedViraGameState>
    ): ActionType[] {
        const rules = context.gameState.auctionRules()
        const actions: ActionType[] = []
        if (rules.biddable(playerId).length > 0) {
            actions.push(ActionType.Bid)
        }
        if (rules.canPass(playerId)) {
            actions.push(ActionType.Pass)
        }
        return actions
    }

    enter(context: MachineContext<HydratedViraGameState>) {
        const state = context.gameState
        state.beginTurn(state.nextBidder())
    }

    onAction(_action: BiddingAction, context: MachineContext<HydratedViraGameState>): MachineState {
        const state = context.gameState
        state.finishTurn()
        return state.auctionRules().isOver() ? afterAuction(state) : MachineState.Bidding
    }
}
