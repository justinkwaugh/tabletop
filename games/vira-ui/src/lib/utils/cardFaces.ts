import { card, Rank, Suit } from '@tabletop/vira'

const SuitNames: Readonly<Record<Suit, string>> = {
    [Suit.Clubs]: 'clubs',
    [Suit.Diamonds]: 'diamonds',
    [Suit.Hearts]: 'hearts',
    [Suit.Spades]: 'spades'
}

const SuitSigns: Readonly<Record<Suit, string>> = {
    [Suit.Clubs]: '♣',
    [Suit.Diamonds]: '♦',
    [Suit.Hearts]: '♥',
    [Suit.Spades]: '♠'
}

const RankNames: Readonly<Record<Rank, string>> = {
    [Rank.Ace]: 'Ace',
    [Rank.King]: 'King',
    [Rank.Queen]: 'Queen',
    [Rank.Jack]: 'Jack',
    [Rank.Ten]: '10',
    [Rank.Nine]: '9',
    [Rank.Eight]: '8',
    [Rank.Seven]: '7',
    [Rank.Six]: '6',
    [Rank.Five]: '5',
    [Rank.Four]: '4',
    [Rank.Three]: '3',
    [Rank.Two]: '2'
}

export function suitName(suit: Suit): string {
    return SuitNames[suit]
}

export function suitSign(suit: Suit): string {
    return SuitSigns[suit]
}

// A card's spoken name, for its tooltip and accessible name: "Queen of hearts".
export function cardName(cardId: string): string {
    const { suit, rank } = card(cardId)
    return `${RankNames[rank]} of ${SuitNames[suit]}`
}

// A card in history and summaries, short: "Q♥".
export function shortCard(cardId: string): string {
    const { suit, rank } = card(cardId)
    return `${rank}${SuitSigns[suit]}`
}

export function capitalized(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1)
}
