import { assertExists } from '@tabletop/common'
import * as Type from 'typebox'

export enum Suit {
    Clubs = 'clubs',
    Spades = 'spades',
    Hearts = 'hearts',
    Diamonds = 'diamonds'
}

export const Suits: readonly Suit[] = [Suit.Clubs, Suit.Spades, Suit.Hearts, Suit.Diamonds]

export enum Rank {
    Ace = 'A',
    Ten = '10',
    King = 'K',
    Queen = 'Q',
    Jack = 'J',
    Nine = '9'
}

export const Ranks: readonly Rank[] = [
    Rank.Ace,
    Rank.Ten,
    Rank.King,
    Rank.Queen,
    Rank.Jack,
    Rank.Nine
]

export type Card = {
    readonly id: string
    readonly suit: Suit
    readonly rank: Rank
    readonly points: number
}

const Copies = [1, 2] as const

export const CardIdSchema = Type.String({
    pattern: '^(clubs|spades|hearts|diamonds)-(A|10|K|Q|J|9)-[12]$',
    default: 'clubs-A-1'
})

// TSR 2.2.2
const RankPoints: Readonly<Record<Rank, number>> = {
    [Rank.Ace]: 11,
    [Rank.Ten]: 10,
    [Rank.King]: 4,
    [Rank.Queen]: 3,
    [Rank.Jack]: 2,
    [Rank.Nine]: 0
}

export const TotalPoints = 240

export function cardId(suit: Suit, rank: Rank, copy: (typeof Copies)[number]): string {
    return `${suit}-${rank}-${copy}`
}

const FullDeck: readonly Card[] = Suits.flatMap((suit) =>
    Ranks.flatMap((rank) =>
        Copies.map((copy) => ({
            id: cardId(suit, rank, copy),
            suit,
            rank,
            points: RankPoints[rank]
        }))
    )
)

const CardsById: ReadonlyMap<string, Card> = new Map(FullDeck.map((card) => [card.id, card]))

export function deckOf(withoutNines: boolean): readonly Card[] {
    return withoutNines ? FullDeck.filter((card) => card.rank !== Rank.Nine) : FullDeck
}

export function card(id: string): Card {
    const found = CardsById.get(id)
    assertExists(found, `Unknown card ${id}`)
    return found
}

export function cardPoints(cardIds: readonly string[]): number {
    return cardIds.reduce((sum, id) => sum + card(id).points, 0)
}

export function isCard(id: string, suit: Suit, rank: Rank): boolean {
    const found = card(id)
    return found.suit === suit && found.rank === rank
}

export function isClubQueen(id: string): boolean {
    return isCard(id, Suit.Clubs, Rank.Queen)
}

export function isDulle(id: string): boolean {
    return isCard(id, Suit.Hearts, Rank.Ten)
}

export function isFox(id: string): boolean {
    return isCard(id, Suit.Diamonds, Rank.Ace)
}

export function isCharlie(id: string): boolean {
    return isCard(id, Suit.Clubs, Rank.Jack)
}
