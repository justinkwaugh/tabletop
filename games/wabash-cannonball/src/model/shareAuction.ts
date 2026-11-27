import { PassableBidding, turnOrderFrom } from '@tabletop/common'
import type { RailroadId } from '../components/railroads.js'
import type { HydratedWabashGameState, ShareAuctionKind } from './gameState.js'
import { findRailroad, railroadIncome, sharesSold, type BoardState } from './network.js'

// Initial auctions and Capitalization: every auction's minimum is the railroad's dividend
// as if the offered share were sold, rounded up; for an opening share, its income.
export function minimumBid(board: BoardState, railroadId: RailroadId): number {
    const sold = sharesSold(findRailroad(board, railroadId))
    return Math.ceil(railroadIncome(board, railroadId) / (sold + 1))
}

export function openShareAuction(
    state: HydratedWabashGameState,
    kind: ShareAuctionKind,
    railroadId: RailroadId,
    openerId: string
) {
    state.shareAuction = {
        kind,
        railroadId,
        bidding: PassableBidding.openWithoutBid(
            `${railroadId}-${state.actionCount}`,
            turnOrderFrom(state.seatOrder, openerId)
        )
    }
}
