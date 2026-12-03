import { assertExists } from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { AuctionKind } from '../model/auction.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { openShareAuction, settleShareAuction, type ShareSale } from '../model/shareAuctionRules.js'

// Each initial auction is opened by the owner of the share sold before it; once the last is
// sold, the turns begin. An auction nobody can afford to bid in is over as it opens, and goes
// free to its opener just as when everyone passes.
export function openNextInitialOffering(
    state: HydratedPrairieGameState,
    openerId: string
): MachineState {
    const railroadId = state.nextInitialOffering()
    if (railroadId === undefined) {
        return MachineState.ChoosingCard
    }
    openShareAuction(state, { kind: AuctionKind.InitialOffering, railroadId, openerId })
    const sale = settleShareAuction(state)
    return sale ? afterSale(state, sale) : MachineState.Bidding
}

// Where play goes once a share has been sold, or found no buyer: an Offer Stock's turn ends;
// an initial share's owner makes its free first segment, or the next initial auction opens.
export function afterSale(state: HydratedPrairieGameState, sale: ShareSale): MachineState {
    if (sale.kind === AuctionKind.OfferStock) {
        return endTurn(state)
    }
    assertExists(sale.buyerId, 'An initial share always finds an owner')
    if (state.freeFirstLinks(sale.railroadId).length > 0) {
        state.freeBuild = { railroadId: sale.railroadId, playerId: sale.buyerId }
        return MachineState.FreeBuild
    }
    return openNextInitialOffering(state, sale.buyerId)
}

// The card's action is over: the card leaves play and the next player clockwise takes a turn.
export function endTurn(state: HydratedPrairieGameState): MachineState {
    state.cardInPlay = undefined
    state.growth = undefined
    state.turnManager.endTurn(state.actionCount)
    return MachineState.ChoosingCard
}

// The final payoff is paid: the turn ends, and with it the game.
export function endGame(state: HydratedPrairieGameState): MachineState {
    state.cardInPlay = undefined
    state.turnManager.endTurn(state.actionCount)
    return MachineState.EndOfGame
}
