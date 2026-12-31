import { describe, expect, it } from 'vitest'
import { Deck, Suit, SuitCategory, partnerSuit, strength, suitCategory } from './cards.js'

describe('the pack', () => {
    it('has 52 different cards', () => {
        expect(new Set(Deck.map((card) => card.id)).size).toBe(52)
    })

    it('ranks Ace high and 2 low', () => {
        expect(strength('hearts-A')).toBeGreaterThan(strength('hearts-K'))
        expect(strength('hearts-3')).toBeGreaterThan(strength('hearts-2'))
    })
})

describe('Preference', () => {
    it('pairs the suits of each colour', () => {
        expect(partnerSuit(Suit.Hearts)).toBe(Suit.Diamonds)
        expect(partnerSuit(Suit.Spades)).toBe(Suit.Clubs)
    })

    it('makes the other suit of its colour Second Preference and the others Common', () => {
        expect(suitCategory(Suit.Clubs, Suit.Clubs)).toBe(SuitCategory.Preference)
        expect(suitCategory(Suit.Spades, Suit.Clubs)).toBe(SuitCategory.SecondPreference)
        expect(suitCategory(Suit.Hearts, Suit.Clubs)).toBe(SuitCategory.Common)
        expect(suitCategory(Suit.Diamonds, Suit.Clubs)).toBe(SuitCategory.Common)
    })
})
