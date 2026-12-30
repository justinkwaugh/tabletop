import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assertExists, GameAction, HydratableAction } from '@tabletop/common'
import { openBids, type RevealedBid } from '@tabletop/card-territory'
import { ActionType } from '../definition/actions.js'
import { FactionId, PieceId } from '../model/board.js'
import { CardId, rankOf } from '../model/cards.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'

export type RevealBidsMetadata = Type.Static<typeof RevealBidsMetadata>
export const RevealBidsMetadata = Type.Object({
    bids: Type.Array(Type.Object({ factionId: FactionId, cardId: CardId })),
    // The colours in their new turn order.
    seats: Type.Array(FactionId),
    // The small pyramid on the first colour's starting card, laid at once.
    pieceId: PieceId
})

// The bids are shown and set the turn order, highest number first, level ones in the order they
// already sat. The first colour's card is laid in the middle of the table with a small pyramid.
export type RevealBids = Type.Static<typeof RevealBids>
export const RevealBids = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.RevealBids),
            revealsInfo: Type.Literal(true),
            metadata: Type.Optional(RevealBidsMetadata)
        })
    ])
)

export const RevealBidsValidator = Compile(RevealBids)

export function isRevealBids(action?: GameAction): action is RevealBids {
    return action?.type === ActionType.RevealBids
}

export class HydratedRevealBids extends HydratableAction<typeof RevealBids> implements RevealBids {
    declare type: ActionType.RevealBids
    declare revealsInfo: true
    declare metadata?: RevealBidsMetadata

    constructor(data: RevealBids) {
        super(data, RevealBidsValidator)
    }

    apply(state: HydratedZarkCityGameState) {
        const { bids } = openBids(state.seats.map((factionId) => state.faction(factionId)))
        for (const { factionId, cardId } of bids) state.faction(factionId).starter = cardId
        const numberOf = (bid: RevealedBid) => rankOf(bid.cardId)
        const seats = bids.toSorted((a, b) => numberOf(b) - numberOf(a)).map((bid) => bid.factionId)
        state.reseat(seats)
        const [first] = seats
        assertExists(first, 'A colour goes first')
        const pieceId = state.layStarter(first, { x: 0, y: 0 })
        this.metadata = { bids, seats, pieceId }
    }
}
