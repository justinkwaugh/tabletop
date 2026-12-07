import { OPENING_AUCTION_ORDER } from '../components/railroads.js'
import { MachineState } from '../definition/states.js'
import { ShareAuctionKind, type HydratedWabashGameState } from '../model/gameState.js'
import { nextTurnEvent } from '../model/events.js'
import { sharesSold } from '../model/network.js'
import { openShareAuction, type ShareSale } from '../model/shareAuction.js'

export function afterSale(state: HydratedWabashGameState, sale: ShareSale): MachineState {
    switch (sale.kind) {
        case ShareAuctionKind.Initial:
            return afterOpeningSale(state, sale.buyerId)
        case ShareAuctionKind.Capitalization:
        case ShareAuctionKind.Wabash:
            return afterDecision(state)
    }
}

// Initial auctions: each buyer opens the next railroad in the opening order.
function afterOpeningSale(state: HydratedWabashGameState, buyerId: string): MachineState {
    const railroadId = OPENING_AUCTION_ORDER.find((id) => sharesSold(state.railroad(id)) === 0)
    if (railroadId === undefined) {
        return MachineState.ChoosingDecision
    }
    openShareAuction(state, ShareAuctionKind.Initial, railroadId, buyerId)
    return MachineState.ShareBidding
}

export function afterDecision(state: HydratedWabashGameState): MachineState {
    return nextTurnEvent(state) === undefined ? endTurn(state) : MachineState.ResolvingEvents
}

// Turn: play passes to the player on the left.
export function endTurn(state: HydratedWabashGameState): MachineState {
    state.turnManager.endTurn(state.actionCount)
    return MachineState.ChoosingDecision
}
