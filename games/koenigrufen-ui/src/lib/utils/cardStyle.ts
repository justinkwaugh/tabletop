import type { CardShape } from '@tabletop/card-games-ui'
import { card, Face, isRed, Skus, Suit, type Pip, type SuitCard } from '@tabletop/koenigrufen'

// The packs a viewer may play with: the indexed Tarot Nouveau, the Industrie und Glück Tarock as
// printed, which names its trumps in Roman numerals, or the drawn Minimal pack.
export const CardDeck = {
    TarotNouveau: 'tarotNouveau',
    IndustrieUndGlueck: 'industrieUndGlueck',
    Minimal: 'minimal'
} as const
export type CardDeck = (typeof CardDeck)[keyof typeof CardDeck]

export type CardStyle = {
    uniformPips: boolean
    deck: CardDeck
}

export const StandardStyle: CardStyle = { uniformPips: false, deck: CardDeck.TarotNouveau }

// The viewer's saved choices name a pack by two switches; the Minimal one wins.
export function chosenDeck(choices: { classicDeck: boolean; minimalDeck: boolean }): CardDeck {
    if (choices.minimalDeck) {
        return CardDeck.Minimal
    }
    return choices.classicDeck ? CardDeck.IndustrieUndGlueck : CardDeck.TarotNouveau
}

export function deckChoices(deck: CardDeck): { classicDeck: boolean; minimalDeck: boolean } {
    return {
        classicDeck: deck === CardDeck.IndustrieUndGlueck,
        minimalDeck: deck === CardDeck.Minimal
    }
}

// The packs' own proportions, width over height, as their faces are cut. The Minimal pack is drawn
// to the places' own 5:9.
const DeckAspects: Readonly<Record<CardDeck, number>> = {
    [CardDeck.TarotNouveau]: 240 / 432,
    [CardDeck.IndustrieUndGlueck]: 255 / 432,
    [CardDeck.Minimal]: 5 / 9
}

// Places are laid out for a 5:9 width, `--card-w`. Cards of every pack stand as tall as that card,
// so a card's width is this share of it.
export function cardWidthShare(style: CardStyle): number {
    return DeckAspects[style.deck] / (5 / 9)
}

// Every pack stands this tall, for the width its place is laid out for.
export const CardHeight = 9 / 5

export function cardShape(style: CardStyle): CardShape {
    return { width: cardWidthShare(style), height: CardHeight, corner: 0.07 }
}

export const SuitSymbols: Readonly<Record<Suit, string>> = {
    [Suit.Hearts]: '♥',
    [Suit.Diamonds]: '♦',
    [Suit.Spades]: '♠',
    [Suit.Clubs]: '♣'
}

// Red 1 2 3 4 shown as 10 9 8 7, so they rank like the black suits' pips.
const UniformRedPips: Readonly<Record<string, Pip>> = { '1': '10', '2': '9', '3': '8', '4': '7' }

export function shownPip(suitCard: SuitCard, style: CardStyle): Pip | undefined {
    if (suitCard.pip === undefined) {
        return undefined
    }
    return style.uniformPips && isRed(suitCard.suit) ? UniformRedPips[suitCard.pip] : suitCard.pip
}

const RomanNumerals: readonly [number, string][] = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I']
]

// The Tarock pack writes four as IIII, but fourteen as XIV.
export function romanNumeral(value: number): string {
    if (value === 4) {
        return 'IIII'
    }
    let rest = value
    let numeral = ''
    for (const [amount, letters] of RomanNumerals) {
        while (rest >= amount) {
            numeral += letters
            rest -= amount
        }
    }
    return numeral
}

// Trumps are named as their pack prints them: the number in the Tarot Nouveau's or the Minimal
// pack's corner, or the Industrie und Glück's Roman numeral. The Sküs is named by name.
export function trumpIndex(number: number, style: CardStyle): string {
    if (number === Skus) {
        return 'Sküs'
    }
    return style.deck === CardDeck.IndustrieUndGlueck ? romanNumeral(number) : String(number)
}

export function suitCardRank(suitCard: SuitCard, style: CardStyle): string {
    return suitCard.face ?? shownPip(suitCard, style) ?? ''
}

export function cardLabel(cardId: string, style: CardStyle): string {
    const found = card(cardId)
    if (found.kind === 'trump') {
        return trumpIndex(found.number, style)
    }
    return `${suitCardRank(found, style)}${SuitSymbols[found.suit]}`
}

// A card's name where it is drawn (its tooltip and accessible name). Industrie und Glück trumps
// carry only Roman numerals, so their name adds the number: "XII (12)".
export function cardTitle(cardId: string, style: CardStyle): string {
    const found = card(cardId)
    const label = cardLabel(cardId, style)
    return found.kind === 'trump' &&
        style.deck === CardDeck.IndustrieUndGlueck &&
        found.number !== Skus
        ? `${label} (${found.number})`
        : label
}

export const FaceNames: Readonly<Record<Face, string>> = {
    [Face.King]: 'King',
    [Face.Queen]: 'Queen',
    [Face.Cavall]: 'Cavall',
    [Face.Jack]: 'Jack'
}

// The tag on an open Industrie und Glück card, whose corners print no rank: its rank and suit, or a
// trump's number in Arabic numerals, which fit the narrow strip that shows where Roman ones do not.
export function openCardTag(cardId: string, style: CardStyle): { text: string; red: boolean } {
    const found = card(cardId)
    if (found.kind === 'trump') {
        return { text: found.number === Skus ? 'Sküs' : String(found.number), red: false }
    }
    return {
        text: `${suitCardRank(found, style)}${SuitSymbols[found.suit]}`,
        red: isRed(found.suit)
    }
}
