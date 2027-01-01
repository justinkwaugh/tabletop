import * as Type from 'typebox'

// The Zark City deck: five suits of thirteen square cards, ace to king, and no jokers.
export enum ZarkSuit {
    Stars = 'stars',
    Spades = 'spades',
    Hearts = 'hearts',
    Clubs = 'clubs',
    Diamonds = 'diamonds'
}

export const ZARK_SUITS = [
    ZarkSuit.Stars,
    ZarkSuit.Spades,
    ZarkSuit.Hearts,
    ZarkSuit.Clubs,
    ZarkSuit.Diamonds
] as const

export const RANKS_PER_SUIT = 13
export const ACE = 1
export const JACK = 11
export const QUEEN = 12
export const KING = 13
export const CARD_COUNT = ZARK_SUITS.length * RANKS_PER_SUIT
export const HAND_LIMIT = 6

// Ids run suit by suit, ace to king.
export const CardId = Type.Integer({ minimum: 0, maximum: CARD_COUNT - 1 })
export type CardId = Type.Static<typeof CardId>

export const ALL_CARDS: readonly number[] = Array.from({ length: CARD_COUNT }, (_, id) => id)

export function suitOf(cardId: number): ZarkSuit {
    const suit = ZARK_SUITS[Math.floor(cardId / RANKS_PER_SUIT)]
    if (suit === undefined) throw Error(`Card ${cardId} has no suit`)
    return suit
}

export function rankOf(cardId: number): number {
    return (cardId % RANKS_PER_SUIT) + 1
}

export function cardOf(suit: ZarkSuit, rank: number): number {
    return ZARK_SUITS.indexOf(suit) * RANKS_PER_SUIT + rank - 1
}

// The cards that make the board: two to ten.
export function isNumberCard(cardId: number): boolean {
    const rank = rankOf(cardId)
    return rank >= 2 && rank <= 10
}

// What a card is worth spent on an attack: a king 3, a queen 2, a jack or an ace 1.
export function attackPoints(cardId: number): number {
    const rank = rankOf(cardId)
    if (rank === KING) return 3
    if (rank === QUEEN) return 2
    if (rank === JACK || rank === ACE) return 1
    return 0
}

export function isAce(cardId: number): boolean {
    return rankOf(cardId) === ACE
}

const RANK_NAMES = [
    'Ace',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Jack',
    'Queen',
    'King'
]

const SUIT_NAMES: Record<ZarkSuit, string> = {
    [ZarkSuit.Stars]: 'Stars',
    [ZarkSuit.Spades]: 'Spades',
    [ZarkSuit.Hearts]: 'Hearts',
    [ZarkSuit.Clubs]: 'Clubs',
    [ZarkSuit.Diamonds]: 'Diamonds'
}

export function suitName(suit: ZarkSuit): string {
    return SUIT_NAMES[suit]
}

export function rankName(rank: number): string {
    const name = RANK_NAMES[rank - 1]
    if (name === undefined) throw Error(`Unknown rank ${rank}`)
    return name
}

export function cardName(cardId: number): string {
    return `${rankName(rankOf(cardId))} of ${suitName(suitOf(cardId))}`
}
