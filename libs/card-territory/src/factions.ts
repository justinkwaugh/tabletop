import * as Type from 'typebox'
import { type Color, Hydratable, Visibility } from '@tabletop/common'
import type { PyramidStock } from './pyramids.js'
import { takeCards } from './piles.js'

// The fields every colour at the table has: its player, and its hand and sealed bid, which only its
// player sees; a hand holds at most `handLimit` cards where the title never lets it grow past that.
// Its id says which colour it is (`HydratedCardFaction.color`). Titles spread these into their own
// colour schema.
export function factionFields(stock: PyramidStock, cardId: Type.TInteger, handLimit?: number) {
    const most = handLimit === undefined ? {} : { maxItems: handLimit }
    return {
        id: stock.factionId,
        playerId: Type.String(),
        hand: Visibility.protect(Type.Array(cardId, most), { policy: Visibility.Policy.Owner }),
        handCount: Type.Integer({
            minimum: 0,
            ...(handLimit === undefined ? {} : { maximum: handLimit })
        }),
        // The card bid face down for turn order, until the bids are shown; none when holding back.
        bid: Visibility.protect(Type.Optional(cardId), { policy: Visibility.Policy.Owner }),
        // Whether the colour's bid is in, or its choice to hold back.
        hasBid: Type.Optional(Type.Boolean())
    }
}

export abstract class HydratedCardFaction<S extends Type.TSchema> extends Hydratable<S> {
    declare id: number
    declare playerId: string
    // Missing where another player's view leaves it out.
    declare hand?: number[]
    declare handCount: number
    declare bid?: number
    declare hasBid?: boolean

    // Read from its id, so it is never stored: the title's colours, in the order it deals them.
    abstract get color(): Color

    knownHand(): number[] {
        const hand = this.hand
        if (hand === undefined) throw Error(`The hand of colour ${this.id} is hidden`)
        return hand
    }

    holds(cardId: number): boolean {
        return this.knownHand().includes(cardId)
    }

    takeFromHand(cardIds: readonly number[]) {
        const hand = this.knownHand()
        takeCards(hand, cardIds)
        this.handCount = hand.length
    }

    addToHand(cardIds: readonly number[]) {
        const hand = this.knownHand()
        hand.push(...cardIds)
        this.handCount = hand.length
    }

    // Empties the hand, returning what it held.
    emptyHand(): number[] {
        const cards = this.knownHand().splice(0)
        this.handCount = 0
        return cards
    }

    // Bids a card face down, or holds back with none.
    sealBid(cardId?: number) {
        if (cardId !== undefined) this.bid = cardId
        this.hasBid = true
    }

    // Turns its bid up, leaving none: the card, or none if it held back.
    openBid(): number | undefined {
        const cardId = this.bid
        this.bid = undefined
        this.hasBid = undefined
        return cardId
    }

    // How many more cards fit under a hand limit.
    room(limit: number): number {
        return Math.max(0, limit - this.handCount)
    }
}
