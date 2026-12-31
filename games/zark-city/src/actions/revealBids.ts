import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assertExists, GameAction, HydratableAction } from '@tabletop/common'
import { openBids } from '@tabletop/card-territory'
import { ActionType } from '../definition/actions.js'
import { PieceId } from '../model/board.js'
import { CardId, rankOf } from '../model/cards.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'

export type RevealBidsMetadata = Type.Static<typeof RevealBidsMetadata>
export const RevealBidsMetadata = Type.Object({
    bids: Type.Array(Type.Object({ playerId: Type.String(), cardId: CardId })),
    // The players in their new turn order.
    seats: Type.Array(Type.String()),
    // The small pyramid on the first player's starting card, laid at once.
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
        const { turnOrder } = state.turnManager
        const opened = openBids(turnOrder.map((playerId) => state.factionOf(playerId)))
        for (const { bidder, cardId } of opened.bids) bidder.starter = cardId
        const bids = opened.bids.map(({ bidder, cardId }) => ({
            playerId: bidder.playerId,
            cardId
        }))
        const seats = bids
            .toSorted((a, b) => rankOf(b.cardId) - rankOf(a.cardId))
            .map((bid) => bid.playerId)
        state.reseat(seats)
        const [first] = seats
        assertExists(first, 'A player goes first')
        const pieceId = state.layStarter(state.factionOf(first).id, { x: 0, y: 0 })
        this.metadata = { bids, seats, pieceId }
    }
}
