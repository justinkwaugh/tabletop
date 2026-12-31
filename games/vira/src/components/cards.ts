import { assertExists } from '@tabletop/common'
import * as Type from 'typebox'

export enum Suit {
    Clubs = 'clubs',
    Diamonds = 'diamonds',
    Hearts = 'hearts',
    Spades = 'spades'
}

export const SuitSchema = Type.Enum(Suit)

export const Suits: readonly Suit[] = [Suit.Clubs, Suit.Diamonds, Suit.Hearts, Suit.Spades]

export enum Rank {
    Ace = 'A',
    King = 'K',
    Queen = 'Q',
    Jack = 'J',
    Ten = '10',
    Nine = '9',
    Eight = '8',
    Seven = '7',
    Six = '6',
    Five = '5',
    Four = '4',
    Three = '3',
    Two = '2'
}

export const Ranks: readonly Rank[] = [
    Rank.Ace,
    Rank.King,
    Rank.Queen,
    Rank.Jack,
    Rank.Ten,
    Rank.Nine,
    Rank.Eight,
    Rank.Seven,
    Rank.Six,
    Rank.Five,
    Rank.Four,
    Rank.Three,
    Rank.Two
]

export type Card = {
    readonly id: string
    readonly suit: Suit
    readonly rank: Rank
}

export const CardIdSchema = Type.String({
    pattern: '^(clubs|diamonds|hearts|spades)-(A|K|Q|J|10|9|8|7|6|5|4|3|2)$',
    default: 'clubs-A'
})

export function cardId(suit: Suit, rank: Rank): string {
    return `${suit}-${rank}`
}

export const Deck: readonly Card[] = Suits.flatMap((suit) =>
    Ranks.map((rank) => ({ id: cardId(suit, rank), suit, rank }))
)

const CardsById: ReadonlyMap<string, Card> = new Map(Deck.map((card) => [card.id, card]))

export function card(id: string): Card {
    const found = CardsById.get(id)
    assertExists(found, `No card ${id}`)
    return found
}

export function suitOf(id: string): Suit {
    return card(id).suit
}

// Ace high, 2 low, in every suit and in trumps.
export function strength(id: string): number {
    return Ranks.length - Ranks.indexOf(card(id).rank)
}

export function isRed(suit: Suit): boolean {
    return suit === Suit.Diamonds || suit === Suit.Hearts
}

// The other suit of the same colour.
export function partnerSuit(suit: Suit): Suit {
    switch (suit) {
        case Suit.Clubs:
            return Suit.Spades
        case Suit.Spades:
            return Suit.Clubs
        case Suit.Diamonds:
            return Suit.Hearts
        case Suit.Hearts:
            return Suit.Diamonds
    }
}

// What a trump suit pays, set each hand by the Preference card.
export enum SuitCategory {
    Common = 'common',
    SecondPreference = 'secondPreference',
    Preference = 'preference'
}

export const SuitCategorySchema = Type.Enum(SuitCategory)

export function suitCategory(suit: Suit, preference: Suit): SuitCategory {
    if (suit === preference) {
        return SuitCategory.Preference
    }
    return suit === partnerSuit(preference) ? SuitCategory.SecondPreference : SuitCategory.Common
}

const CategoryOrder: readonly SuitCategory[] = [
    SuitCategory.Common,
    SuitCategory.SecondPreference,
    SuitCategory.Preference
]

// Suits as a choice of trumps reads them, left to right: the common suits, Second Preference,
// then Preference, as the bid table's columns run (Plain, In colour, In Preference).
export function inTrumpOrder(suits: readonly Suit[], preference: Suit): Suit[] {
    const rank = (suit: Suit) => CategoryOrder.indexOf(suitCategory(suit, preference))
    return Suits.filter((suit) => suits.includes(suit)).sort((a, b) => rank(a) - rank(b))
}
