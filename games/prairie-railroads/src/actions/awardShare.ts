import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { AuctionKind } from '../model/auction.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { ShareSale, settleShareAuction } from '../model/shareAuctionRules.js'

export type AwardShareMetadata = Type.Static<typeof AwardShareMetadata>
export const AwardShareMetadata = Type.Object({
    sale: ShareSale
})

export type AwardShare = Type.Static<typeof AwardShare>
export const AwardShare = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.AwardShare),
            playerId: Type.String(),
            metadata: Type.Optional(AwardShareMetadata)
        })
    ])
)

export const AwardShareValidator = Compile(AwardShare)

export function isAwardShare(action?: GameAction): action is AwardShare {
    return action?.type === ActionType.AwardShare
}

// An initial auction nobody can afford to bid in is over as it opens: the game gives the share
// free to its opener, recording the sale.
export class HydratedAwardShare extends HydratableAction<typeof AwardShare> implements AwardShare {
    declare type: ActionType.AwardShare
    declare playerId: string
    declare metadata?: AwardShareMetadata

    constructor(data: AwardShare) {
        super(data, AwardShareValidator)
    }

    apply(state: HydratedPrairieGameState, _context?: MachineContext) {
        assert(HydratedAwardShare.isDue(state), 'Bidding is still open')
        assert(
            state.auction?.bidding.auctioneerId === this.playerId,
            'The share goes to the auction’s opener'
        )
        const sale = settleShareAuction(state)
        assertExists(sale, 'An auction nobody can bid in is over')
        this.metadata = { sale }
    }

    // An initial auction is open with nobody left able to bid.
    static isDue(state: HydratedPrairieGameState): boolean {
        return (
            state.auction?.kind === AuctionKind.InitialOffering &&
            state.bidding().currentBidderId === undefined
        )
    }
}
