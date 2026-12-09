import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { RailroadId } from '../maps/types.js'
import { AuctionKind } from '../model/auction.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { ShareSale, openShareAuction, settleShareAuction } from '../model/shareAuctionRules.js'

export type OfferShareMetadata = Type.Static<typeof OfferShareMetadata>
export const OfferShareMetadata = Type.Object({
    minimum: Type.Number(),
    withdrawnPlayerIds: Type.Array(Type.String()),
    sale: Type.Optional(ShareSale)
})

export type OfferShare = Type.Static<typeof OfferShare>
export const OfferShare = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.OfferShare),
            playerId: Type.String(),
            metadata: Type.Optional(OfferShareMetadata),
            railroadId: Type.Enum(RailroadId),
            ownShare: Type.Boolean()
        })
    ])
)

export const OfferShareValidator = Compile(OfferShare)

export function isOfferShare(action?: GameAction): action is OfferShare {
    return action?.type === ActionType.OfferShare
}

// The Offer Stock's player names a share and auctions it at a fifth of the railroad's value.
// A treasury share's price goes to the treasury and its bidding starts with the offering
// player; an own share's price goes to its owner, who may not bid, so bidding starts with the
// next player clockwise. A drawn card offers only a treasury share of a railroad with the
// most unsold. When nobody can afford the minimum, the share stays where it was at once.
export class HydratedOfferShare extends HydratableAction<typeof OfferShare> implements OfferShare {
    declare type: ActionType.OfferShare
    declare playerId: string
    declare metadata?: OfferShareMetadata
    declare railroadId: RailroadId
    declare ownShare: boolean

    constructor(data: OfferShare) {
        super(data, OfferShareValidator)
    }

    apply(state: HydratedPrairieGameState, _context?: MachineContext) {
        assert(HydratedOfferShare.isOffering(state, this.playerId), 'You cannot offer a share now')
        this.validateShare(state)
        const minimum = state.minimumBid(this.railroadId)
        const withdrawnPlayerIds = openShareAuction(state, {
            kind: AuctionKind.OfferStock,
            railroadId: this.railroadId,
            openerId: this.playerId,
            sellerId: this.ownShare ? this.playerId : undefined
        })
        const sale = settleShareAuction(state)
        this.metadata = { minimum, withdrawnPlayerIds, ...(sale ? { sale } : {}) }
    }

    private validateShare(state: HydratedPrairieGameState) {
        const drawn = state.cardInPlay?.drawn === true
        if (this.ownShare) {
            assert(!drawn, 'A drawn Offer Stock offers only treasury shares')
            assert(
                state.sharesHeld(this.railroadId, this.playerId) > 0,
                'You hold no share of that railroad'
            )
            return
        }
        assert(
            state.unsoldOffers().includes(this.railroadId),
            'That railroad has no share to offer'
        )
        assert(
            !drawn || state.mostUnsoldOffers().includes(this.railroadId),
            'A drawn Offer Stock offers a railroad with the most unsold shares'
        )
    }

    // The turn player with an Offer Stock in play and no share named yet.
    static isOffering(state: HydratedPrairieGameState, playerId: string): boolean {
        return (
            state.cardInPlay?.kind === CardKind.OfferStock &&
            state.auction === undefined &&
            state.turnPlayerId() === playerId
        )
    }

    static canOffer(state: HydratedPrairieGameState, playerId: string): boolean {
        return (
            HydratedOfferShare.isOffering(state, playerId) && state.shareOffers(playerId).length > 0
        )
    }
}
