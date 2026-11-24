import { PassableBidding, assertExists, turnOrderFrom } from '@tabletop/common'
import type { RailroadId } from '../maps/types.js'
import type { AuctionKind } from './auction.js'
import type { HydratedPrairieGameState } from './gameState.js'

// Bidding runs clockwise in seat order from the opener; a player offering their own share
// sits it out. Returns the players who dropped out at once for want of cash.
export function openShareAuction(
    state: HydratedPrairieGameState,
    {
        kind,
        railroadId,
        openerId,
        sellerId
    }: {
        kind: AuctionKind
        railroadId: RailroadId
        openerId: string
        sellerId?: string
    }
): string[] {
    const seatOrder = turnOrderFrom(state.turnManager.turnOrder, openerId).filter(
        (playerId) => playerId !== sellerId
    )
    state.auction = {
        kind,
        railroadId,
        sellerId,
        bidding: PassableBidding.openWithoutBid(`${railroadId}-${state.actionCount}`, seatOrder)
    }
    return withdrawUnableBidders(state)
}

// Players who cannot afford the next bid drop out so nobody waits on a forced pass.
function withdrawUnableBidders(state: HydratedPrairieGameState): string[] {
    const auction = state.auction
    assertExists(auction, 'No auction in progress')
    const before = state.bidding().remainingPlayerIds
    auction.bidding = state
        .bidding()
        .withdrawBelow(state.smallestBid(), (playerId) => state.getPlayerState(playerId).cash)
    const after = state.bidding().remainingPlayerIds
    return before.filter((playerId) => !after.includes(playerId))
}
