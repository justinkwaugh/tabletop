import { assertExists } from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { AuctionKind } from '../model/auction.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { openShareAuction, type ShareSale } from '../model/shareAuctionRules.js'

// Each initial auction is opened by the owner of the share sold before it; once the last is
// sold, the turns begin.
export function openNextInitialOffering(
    state: HydratedPrairieGameState,
    openerId: string
): MachineState {
    const railroadId = state.nextInitialOffering()
    if (railroadId === undefined) {
        return MachineState.ChoosingCard
    }
    openShareAuction(state, { kind: AuctionKind.InitialOffering, railroadId, openerId })
    return MachineState.Bidding
}

// Where play goes once a share has been sold.
export function afterSale(state: HydratedPrairieGameState, sale: ShareSale): MachineState {
    assertExists(sale.buyerId, 'An initial share always finds an owner')
    if (state.freeFirstLinks(sale.railroadId).length > 0) {
        state.freeBuild = { railroadId: sale.railroadId, playerId: sale.buyerId }
        return MachineState.FreeBuild
    }
    return openNextInitialOffering(state, sale.buyerId)
}
