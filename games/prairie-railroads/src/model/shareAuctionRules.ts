import * as Type from 'typebox'
import { PassableBidding, assertExists, turnOrderFrom } from '@tabletop/common'
import { RailroadId } from '../maps/types.js'
import { AuctionKind, goesFreeToOpener } from './auction.js'
import type { HydratedPrairieGameState } from './gameState.js'
import { START_PLAYER_RAILROAD } from './railroads.js'

// How an auction ended: the buyer and price, or no buyer when the share stayed where it was.
export type ShareSale = Type.Static<typeof ShareSale>
export const ShareSale = Type.Object({
    railroadId: Type.Enum(RailroadId),
    kind: Type.Enum(AuctionKind),
    buyerId: Type.Optional(Type.String()),
    sellerId: Type.Optional(Type.String()),
    price: Type.Number()
})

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

export function placeShareBid(
    state: HydratedPrairieGameState,
    playerId: string,
    amount: number
): string[] {
    const auction = state.auction
    assertExists(auction, 'No auction in progress')
    auction.bidding = state.bidding().bid(playerId, amount)
    return withdrawUnableBidders(state)
}

// A player who passes may not come back into that auction.
export function passShareBid(state: HydratedPrairieGameState, playerId: string) {
    const auction = state.auction
    assertExists(auction, 'No auction in progress')
    auction.bidding = state.bidding().pass(playerId)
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

// Awards the share once bidding is over, clearing the auction; undefined while it continues.
// An initial share nobody bids on goes free to the auction's opener.
export function settleShareAuction(state: HydratedPrairieGameState): ShareSale | undefined {
    const auction = state.auction
    assertExists(auction, 'No auction in progress')
    const bidding = state.bidding()
    const winner = bidding.winner
    const opener = auction.bidding.auctioneerId
    let sale: ShareSale | undefined
    if (winner) {
        sale = {
            railroadId: auction.railroadId,
            kind: auction.kind,
            buyerId: winner.playerId,
            price: winner.amount
        }
    } else if (bidding.unsold) {
        sale =
            goesFreeToOpener(auction.kind) && opener !== undefined
                ? { railroadId: auction.railroadId, kind: auction.kind, buyerId: opener, price: 0 }
                : { railroadId: auction.railroadId, kind: auction.kind, price: 0 }
    }
    if (!sale) {
        return undefined
    }
    if (auction.sellerId !== undefined) {
        sale.sellerId = auction.sellerId
    }
    transferShare(state, sale)
    state.auction = undefined
    return sale
}

// The price goes to the seller of an offered share, else to the railroad's treasury. The MP
// share's first buyer heads the turn order.
function transferShare(state: HydratedPrairieGameState, sale: ShareSale) {
    const buyerId = sale.buyerId
    if (buyerId === undefined) {
        return
    }
    const railroad = state.railroad(sale.railroadId)
    state.getPlayerState(buyerId).cash -= sale.price
    if (sale.sellerId !== undefined) {
        const index = railroad.owners.indexOf(sale.sellerId)
        railroad.owners.splice(index, 1)
        state.getPlayerState(sale.sellerId).cash += sale.price
    } else {
        railroad.treasury += sale.price
    }
    railroad.owners.push(buyerId)
    if (sale.kind === AuctionKind.InitialOffering && sale.railroadId === START_PLAYER_RAILROAD) {
        state.turnManager.newFirstPlayer(buyerId)
    }
}
