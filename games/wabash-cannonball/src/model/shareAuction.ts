import { PassableBidding, turnOrderFrom } from '@tabletop/common'
import type { RailroadId } from '../components/railroads.js'
import type { HydratedWabashGameState, ShareAuctionKind } from './gameState.js'
import type { RailroadState } from './railroadState.js'

// Every auction's minimum is the railroad's dividend as if the offered share were sold,
// rounded up: for an opening share that is the railroad's income.
export function minimumBid(railroad: RailroadState): number {
    return Math.ceil(railroad.income / (railroad.owners.length + 1))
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
