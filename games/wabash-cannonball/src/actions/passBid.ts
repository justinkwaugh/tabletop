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
import { passShareBid } from '../model/shareAuction.js'

export type PassBidMetadata = Type.Static<typeof PassBidMetadata>
export const PassBidMetadata = Type.Object({
    railroadId: Type.Enum(RailroadId)
})

export type PassBid = Type.Static<typeof PassBid>
export const PassBid = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PassBid),
            playerId: Type.String(),
            metadata: Type.Optional(PassBidMetadata)
        })
    ])
)

export const PassBidValidator = Compile(PassBid)

export function isPassBid(action?: GameAction): action is PassBid {
    return action?.type === ActionType.PassBid
}

export class HydratedPassBid extends HydratableAction<typeof PassBid> implements PassBid {
    declare type: ActionType.PassBid
    declare playerId: string
    declare metadata?: PassBidMetadata

    constructor(data: PassBid) {
        super(data, PassBidValidator)
    }

    apply(state: HydratedWabashGameState, _context?: MachineContext) {
        const auction = state.shareAuction
        assertExists(auction, 'No share is up for auction')
        assert(state.bidding().currentBidderId === this.playerId, 'It is not your bid')
        passShareBid(state, this.playerId)
        this.metadata = { railroadId: auction.railroadId }
    }

    static canPass(state: HydratedWabashGameState, playerId: string): boolean {
        return state.shareAuction !== undefined && state.bidding().currentBidderId === playerId
    }
}
