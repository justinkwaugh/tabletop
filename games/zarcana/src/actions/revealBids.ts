import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, pickRandom } from '@tabletop/common'
import { openBids, seatsByBid, strongestBidders } from '@tabletop/card-territory'
import { ActionType } from '../definition/actions.js'
import { CardId } from '../model/cards.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'

export type RevealBidsMetadata = Type.Static<typeof RevealBidsMetadata>
export const RevealBidsMetadata = Type.Object({
    bids: Type.Array(
        Type.Object({ playerId: Type.String(), cardId: CardId, value: Type.Integer() })
    ),
    // The players who held back.
    heldBack: Type.Array(Type.String()),
    // The players to bid again: those tied, or everyone when all held back.
    again: Type.Optional(Type.Array(Type.String())),
    // The players in their new turn order, once the bidding is decided.
    seats: Type.Optional(Type.Array(Type.String())),
    // The first decided at random among bidders tied with no cards left to bid.
    random: Type.Optional(Type.Literal(true))
})

// Every bid card is shown and discarded. The highest value goes first and the rest follow by
// bid, those who held back last; bidders tied for first must bid again, and if everyone held back,
// everyone must bid.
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

    apply(state: HydratedZarcanaGameState) {
        const { turnOrder } = state.turnManager
        const bidderIds = turnOrder.filter((playerId) => state.bidderIds.includes(playerId))
        const opened = openBids(bidderIds.map((playerId) => state.factionOf(playerId)))
        const heldBack = opened.heldBack.map((bidder) => bidder.playerId)
        const bids = opened.bids.map(({ bidder, cardId }) => {
            return { playerId: bidder.playerId, cardId, value: state.cardValue(cardId) }
        })
        for (const { playerId, cardId, value } of bids) {
            const faction = state.factionOf(playerId)
            faction.takeFromHand([cardId])
            faction.bidValues = [...(faction.bidValues ?? []), value]
        }
        state.discard.push(...bids.map((bid) => bid.cardId))
        const metadata: RevealBidsMetadata = { bids, heldBack }
        this.metadata = metadata
        const contenders =
            bids.length > 0
                ? strongestBidders(bids, (bid) => bid.value).map((bid) => bid.playerId)
                : bidderIds
        const [winner] = contenders
        if (winner !== undefined && contenders.length === 1 && bids.length > 0) {
            metadata.seats = this.settle(state, winner)
            return
        }
        const canBid = contenders.filter((playerId) => state.factionOf(playerId).handCount > 0)
        if (canBid.length === 0) {
            const drawn = pickRandom(contenders, state.getPublicPrng().random)
            metadata.seats = this.settle(state, drawn)
            metadata.random = true
            return
        }
        state.bidderIds = contenders
        state.mandatoryBids = true
        metadata.again = contenders
    }

    private settle(state: HydratedZarcanaGameState, firstId: string): string[] {
        const seats = seatsByBid(
            state.turnManager.turnOrder,
            firstId,
            (playerId) => state.factionOf(playerId).bidValues ?? []
        )
        for (const faction of state.factions) faction.bidValues = undefined
        state.bidderIds = []
        state.mandatoryBids = false
        state.reseat(seats)
        return seats
    }
}
