import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { RailroadId } from '../components/railroads.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { placeShareBid, smallestBid } from '../model/shareAuction.js'

export type PlaceBidMetadata = Type.Static<typeof PlaceBidMetadata>
export const PlaceBidMetadata = Type.Object({
    railroadId: Type.Enum(RailroadId),
    withdrawnPlayerIds: Type.Array(Type.String())
})

export type PlaceBid = Type.Static<typeof PlaceBid>
export const PlaceBid = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PlaceBid),
            playerId: Type.String(),
            metadata: Type.Optional(PlaceBidMetadata),
            amount: Type.Number()
        })
    ])
)

export const PlaceBidValidator = Compile(PlaceBid)

export function isPlaceBid(action?: GameAction): action is PlaceBid {
    return action?.type === ActionType.PlaceBid
}

export class HydratedPlaceBid extends HydratableAction<typeof PlaceBid> implements PlaceBid {
    declare type: ActionType.PlaceBid
    declare playerId: string
    declare metadata?: PlaceBidMetadata
    declare amount: number

    constructor(data: PlaceBid) {
        super(data, PlaceBidValidator)
    }

    // Rulings, bidding: whole dollars, at least the smallest bid, never above the cash.
    apply(state: HydratedWabashGameState, _context?: MachineContext) {
        const auction = state.shareAuction
        assertExists(auction, 'No share is up for auction')
        assert(state.bidding().currentBidderId === this.playerId, 'It is not your bid')
        assert(Number.isSafeInteger(this.amount), 'Bids are whole dollars')
        const smallest = smallestBid(state)
        assert(this.amount >= smallest, 'The bid must be at least $' + smallest)
        assert(
            this.amount <= state.getPlayerState(this.playerId).cash,
            'A bid cannot be more than your cash'
        )
        const withdrawnPlayerIds = placeShareBid(state, this.playerId, this.amount)
        this.metadata = { railroadId: auction.railroadId, withdrawnPlayerIds }
    }

    static canBid(state: HydratedWabashGameState, playerId: string): boolean {
        return (
            state.shareAuction !== undefined &&
            state.bidding().currentBidderId === playerId &&
            state.getPlayerState(playerId).cash >= smallestBid(state)
        )
    }
}
