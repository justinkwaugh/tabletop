// The 78-card tarot: the 22 major arcana are ids 0–21 by their number; then each suit's ace to
// king.
export const TAROT_CARD_COUNT = 78
export const MAJOR_COUNT = 22

export enum Major {
    Fool = 0,
    Magician = 1,
    HighPriestess = 2,
    Empress = 3,
    Emperor = 4,
    Hierophant = 5,
    Lovers = 6,
    Chariot = 7,
    Strength = 8,
    Hermit = 9,
    WheelOfFortune = 10,
    Justice = 11,
    HangedMan = 12,
    Death = 13,
    Temperance = 14,
    Devil = 15,
    Tower = 16,
    Star = 17,
    Moon = 18,
    Sun = 19,
    Judgement = 20,
    World = 21
}

export enum Suit {
    Cups = 'cups',
    Discs = 'discs',
    Swords = 'swords',
    Rods = 'rods'
}

export const SUITS = [Suit.Cups, Suit.Discs, Suit.Swords, Suit.Rods] as const

export const RANKS_PER_SUIT = 14
export const PAGE = 11
export const KNIGHT = 12
export const QUEEN = 13
export const KING = 14

export const TAROT_CARDS: readonly number[] = Array.from(
    { length: TAROT_CARD_COUNT },
    (_, id) => id
)

export function isTarotCard(value: number): boolean {
    return Number.isInteger(value) && value >= 0 && value < TAROT_CARD_COUNT
}

export function isMajor(cardId: number): boolean {
    return Number.isInteger(cardId) && cardId >= 0 && cardId < MAJOR_COUNT
}

const MAJORS: readonly Major[] = Object.values(Major).filter(
    (value): value is Major => typeof value === 'number'
)

export function majorOf(cardId: number): Major | undefined {
    return MAJORS.find((major) => major === cardId)
}

export function suitOf(cardId: number): Suit | undefined {
    if (!isTarotCard(cardId) || isMajor(cardId)) return undefined
    return SUITS[Math.floor((cardId - MAJOR_COUNT) / RANKS_PER_SUIT)]
}

// Ace 1 … ten 10, page 11, knight 12, queen 13, king 14; undefined for a major arcana.
export function rankOf(cardId: number): number | undefined {
    if (suitOf(cardId) === undefined) return undefined
    return ((cardId - MAJOR_COUNT) % RANKS_PER_SUIT) + 1
}

export function minorCard(suit: Suit, rank: number): number {
    return MAJOR_COUNT + SUITS.indexOf(suit) * RANKS_PER_SUIT + rank - 1
}

export function isRoyalty(cardId: number): boolean {
    const rank = rankOf(cardId)
    return rank !== undefined && rank >= PAGE
}

const MAJOR_NAMES: Record<Major, string> = {
    [Major.Fool]: 'The Fool',
    [Major.Magician]: 'The Magician',
    [Major.HighPriestess]: 'The High Priestess',
    [Major.Empress]: 'The Empress',
    [Major.Emperor]: 'The Emperor',
    [Major.Hierophant]: 'The Hierophant',
    [Major.Lovers]: 'The Lovers',
    [Major.Chariot]: 'The Chariot',
    [Major.Strength]: 'Strength',
    [Major.Hermit]: 'The Hermit',
    [Major.WheelOfFortune]: 'Wheel of Fortune',
    [Major.Justice]: 'Justice',
    [Major.HangedMan]: 'The Hanged Man',
    [Major.Death]: 'Death',
    [Major.Temperance]: 'Temperance',
    [Major.Devil]: 'The Devil',
    [Major.Tower]: 'The Tower',
    [Major.Star]: 'The Star',
    [Major.Moon]: 'The Moon',
    [Major.Sun]: 'The Sun',
    [Major.Judgement]: 'Judgement',
    [Major.World]: 'The World'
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
    'Page',
    'Knight',
    'Queen',
    'King'
]

const SUIT_NAMES: Record<Suit, string> = {
    [Suit.Cups]: 'Cups',
    [Suit.Discs]: 'Discs',
    [Suit.Swords]: 'Swords',
    [Suit.Rods]: 'Rods'
}

export function majorName(major: Major): string {
    return MAJOR_NAMES[major]
}

export function suitName(suit: Suit): string {
    return SUIT_NAMES[suit]
}

export function rankName(rank: number): string {
    const name = RANK_NAMES[rank - 1]
    if (name === undefined) throw Error(`Unknown rank ${rank}`)
    return name
}

export function tarotCardName(cardId: number): string {
    const suit = suitOf(cardId)
    const rank = rankOf(cardId)
    if (suit !== undefined && rank !== undefined) return `${rankName(rank)} of ${suitName(suit)}`
    const major = majorOf(cardId)
    if (major === undefined) throw Error(`Card ${cardId} is not a tarot card`)
    return majorName(major)
}
