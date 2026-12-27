import { card, Rank, Suit } from '@tabletop/doppelkopf'

// The width of a card over its height, as the pack's faces are cut.
export const CardAspect = 389 / 540

export const SuitSymbols: Readonly<Record<Suit, string>> = {
    [Suit.Clubs]: '♣',
    [Suit.Spades]: '♠',
    [Suit.Hearts]: '♥',
    [Suit.Diamonds]: '♦'
}

// As the German pack prints them: D for the Dame, B for the Bube.
export const RankLetters: Readonly<Record<Rank, string>> = {
    [Rank.Ace]: 'A',
    [Rank.Ten]: '10',
    [Rank.King]: 'K',
    [Rank.Queen]: 'D',
    [Rank.Jack]: 'B',
    [Rank.Nine]: '9'
}

const RankNames: Readonly<Record<Rank, string>> = {
    [Rank.Ace]: 'Ace',
    [Rank.Ten]: '10',
    [Rank.King]: 'King',
    [Rank.Queen]: 'Queen',
    [Rank.Jack]: 'Jack',
    [Rank.Nine]: '9'
}

const SuitNames: Readonly<Record<Suit, string>> = {
    [Suit.Clubs]: 'Clubs',
    [Suit.Spades]: 'Spades',
    [Suit.Hearts]: 'Hearts',
    [Suit.Diamonds]: 'Diamonds'
}

export function isRed(suit: Suit): boolean {
    return suit === Suit.Hearts || suit === Suit.Diamonds
}

export function faceLabel(suit: Suit, rank: Rank): string {
    return `${SuitSymbols[suit]}${RankLetters[rank]}`
}

export function cardLabel(cardId: string): string {
    const { suit, rank } = card(cardId)
    return faceLabel(suit, rank)
}

export function cardTitle(cardId: string): string {
    const { suit, rank } = card(cardId)
    return `${RankNames[rank]} of ${SuitNames[suit]}`
}
