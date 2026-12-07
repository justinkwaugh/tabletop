import * as Type from 'typebox'
import { PassableBidding, assertExists, turnOrderFrom } from '@tabletop/common'
import { RAILROAD_IDS, RailroadId, railroadDefinition } from '../components/railroads.js'
import { ShareAuctionKind, type HydratedWabashGameState } from './gameState.js'
import { addShare, findRailroad, railroadIncome, sharesSold, type BoardState } from './network.js'

export type ShareSale = Type.Static<typeof ShareSale>
export const ShareSale = Type.Object({
    railroadId: Type.Enum(RailroadId),
    kind: Type.Enum(ShareAuctionKind),
    buyerId: Type.String(),
    price: Type.Integer({ minimum: 0 })
})

// Initial auctions and Capitalization: every auction's minimum is the railroad's dividend
// as if the offered share were sold, rounded up; for an opening share, its income.
export function minimumBid(board: BoardState, railroadId: RailroadId): number {
    const sold = sharesSold(findRailroad(board, railroadId))
    return Math.ceil(railroadIncome(board, railroadId) / (sold + 1))
}

// Rulings, bidding: whole dollars, each bid above the last and at least the minimum.
export function smallestBid(state: HydratedWabashGameState): number {
    const auction = state.shareAuction
    assertExists(auction, 'No share auction in progress')
    const bidding = state.bidding()
    return bidding.hasBid ? bidding.highBid + 1 : minimumBid(state, auction.railroadId)
}

export function openShareAuction(
    state: HydratedWabashGameState,
    kind: ShareAuctionKind,
    railroadId: RailroadId,
    openerId: string
): string[] {
    state.shareAuction = {
        kind,
        railroadId,
        bidding: PassableBidding.openWithoutBid(
            `${railroadId}-${state.actionCount}`,
            turnOrderFrom(state.seatOrder, openerId)
        )
    }
    return withdrawUnableBidders(state)
}

export function placeShareBid(
    state: HydratedWabashGameState,
    playerId: string,
    amount: number
): string[] {
    const auction = state.shareAuction
    assertExists(auction, 'No share auction in progress')
    auction.bidding = state.bidding().bid(playerId, amount)
    return withdrawUnableBidders(state)
}

export function passShareBid(state: HydratedWabashGameState, playerId: string) {
    const auction = state.shareAuction
    assertExists(auction, 'No share auction in progress')
    auction.bidding = state.bidding().pass(playerId)
}

// Rulings, bidding: a player who cannot afford the next legal bid is passed out.
function withdrawUnableBidders(state: HydratedWabashGameState): string[] {
    const auction = state.shareAuction
    assertExists(auction, 'No share auction in progress')
    const before = state.bidding().remainingPlayerIds
    auction.bidding = state
        .bidding()
        .withdrawBelow(smallestBid(state), (playerId) => state.getPlayerState(playerId).cash)
    const after = state.bidding().remainingPlayerIds
    return before.filter((playerId) => !after.includes(playerId))
}

export function isShareAuctionOver(state: HydratedWabashGameState): boolean {
    return state.bidding().currentBidderId === undefined
}

// Initial auctions, Capitalization and The Wabash: the highest bid buys the share and the
// price goes to the treasury; a share nobody bids on goes to its opener for nothing.
export function settleShareAuction(state: HydratedWabashGameState): ShareSale {
    const auction = state.shareAuction
    assertExists(auction, 'No share auction in progress')
    const bidding = state.bidding()
    const openerId = auction.bidding.auctioneerId
    const winner =
        bidding.winner ??
        (bidding.unsold && openerId !== undefined ? { playerId: openerId, amount: 0 } : undefined)
    assertExists(winner, 'The share auction is still open')
    const sale: ShareSale = {
        railroadId: auction.railroadId,
        kind: auction.kind,
        buyerId: winner.playerId,
        price: winner.amount
    }
    state.getPlayerState(sale.buyerId).cash -= sale.price
    const railroad = state.railroad(sale.railroadId)
    railroad.treasury += sale.price
    addShare(railroad, sale.buyerId)
    state.shareAuction = undefined
    return sale
}

// Capitalization: any unsold share of an open railroad; the Wabash only once it is open.
export function offerRefusal(board: BoardState, railroadId: RailroadId): string | undefined {
    const railroad = findRailroad(board, railroadId)
    if (railroad.track.length === 0) {
        return 'The Wabash has not opened'
    }
    if (sharesSold(railroad) === railroadDefinition(railroadId).shares) {
        return 'That railroad has no unsold share'
    }
    return undefined
}

export function offerableRailroads(board: BoardState): RailroadId[] {
    return RAILROAD_IDS.filter((railroadId) => offerRefusal(board, railroadId) === undefined)
}
