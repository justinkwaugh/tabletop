import * as Type from 'typebox'
import {
    isMajor,
    isRoyalty,
    majorOf,
    rankOf,
    suitOf,
    TAROT_CARD_COUNT,
    TAROT_CARDS,
    tarotCardName
} from '@tabletop/card-territory'

export const HAND_LIMIT = 6
export const ROYALTY_VALUE = 11

// Two cards many tarot decks carry besides the 78, which the rules give powers: ids after the
// tarot's.
export const GATEWAY = TAROT_CARD_COUNT
export const DOPPELGANGER = TAROT_CARD_COUNT + 1
export const CARD_COUNT = TAROT_CARD_COUNT + 2

export const CardId = Type.Integer({ minimum: 0, maximum: CARD_COUNT - 1 })
export type CardId = Type.Static<typeof CardId>

export function isCardId(value: number): boolean {
    return Number.isInteger(value) && value >= 0 && value < CARD_COUNT
}

export function isExtraCard(cardId: number): boolean {
    return cardId === GATEWAY || cardId === DOPPELGANGER
}

export function deckCards(extraCards: boolean): number[] {
    return extraCards ? [...TAROT_CARDS, GATEWAY, DOPPELGANGER] : [...TAROT_CARDS]
}

// The majors and the two extra cards: one "suit" for discarding doubles.
export function isTrump(cardId: number): boolean {
    return isMajor(cardId) || isExtraCard(cardId)
}

// What a card scores and bids: a spot card its number, royalty 11, a major its number, the
// Gateway 0. The Doppelganger's is that of the card it mimics, so the state works it out.
export function printedValue(cardId: number): number {
    if (cardId === GATEWAY) return 0
    if (cardId === DOPPELGANGER) throw Error("The Doppelganger's value is the last discard's")
    const major = majorOf(cardId)
    if (major !== undefined) return major
    return isRoyalty(cardId) ? ROYALTY_VALUE : (rankOf(cardId) ?? 0)
}

// Cards of one suit, or both trumps, may be discarded together for a wild power.
export function sameSuit(a: number, b: number): boolean {
    if (isTrump(a) || isTrump(b)) return isTrump(a) && isTrump(b)
    return suitOf(a) === suitOf(b)
}

export function cardName(cardId: number): string {
    if (cardId === GATEWAY) return 'The Gateway'
    if (cardId === DOPPELGANGER) return 'The Doppelganger'
    return tarotCardName(cardId)
}
