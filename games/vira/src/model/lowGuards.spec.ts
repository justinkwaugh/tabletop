import { describe, expect, it } from 'vitest'
import { Suit } from '../components/cards.js'
import { cards } from '../util/testHelper.js'
import { lowGuards, lowGuardSuits } from './lowGuards.js'

describe('low guards', () => {
    it('counts a 2, and a 4, 6, 8 or 10 with half its pips less one of lower cards', () => {
        expect(lowGuardSuits(cards(Suit.Hearts, '2'))).toBe(1)
        expect(lowGuardSuits(cards(Suit.Hearts, '4', '3'))).toBe(1)
        expect(lowGuardSuits(cards(Suit.Hearts, '6', '5', '3'))).toBe(1)
        expect(lowGuardSuits(cards(Suit.Hearts, '8', '7', '5', '3'))).toBe(1)
        expect(lowGuardSuits(cards(Suit.Hearts, '10', '9', '7', '6', '5'))).toBe(1)
    })

    it('needs enough lower cards', () => {
        expect(lowGuardSuits(cards(Suit.Hearts, '4'))).toBe(0)
        expect(lowGuardSuits(cards(Suit.Hearts, '6', '5'))).toBe(0)
        expect(lowGuardSuits(cards(Suit.Hearts, '10', '9', '7', '6'))).toBe(0)
        expect(lowGuardSuits(cards(Suit.Hearts, 'A', 'K', '5', '3'))).toBe(0)
    })

    it('is not spoilt by higher cards of the suit (Pagat: Q-10-8-7-6-3)', () => {
        expect(lowGuardSuits(cards(Suit.Hearts, 'Q', '10', '8', '7', '6', '3'))).toBe(1)
    })

    it('counts suits, not low guards', () => {
        expect(lowGuardSuits(cards(Suit.Hearts, '2', '4', '3'))).toBe(1)
        expect(
            lowGuardSuits([...cards(Suit.Hearts, '2'), ...cards(Suit.Spades, '6', '4', '3')])
        ).toBe(2)
    })

    it('shows each suit’s smallest guard: its top card and the lowest cards it needs', () => {
        expect(lowGuards(cards(Suit.Hearts, 'Q', '10', '8', '7', '6', '3'))).toEqual([
            cards(Suit.Hearts, '3', '6', '7', '8')
        ])
        expect(lowGuards(cards(Suit.Hearts, '2', '4', '3'))).toEqual([cards(Suit.Hearts, '2')])
        expect(lowGuards(cards(Suit.Hearts, '6', '5', '3', '2'))).toEqual([cards(Suit.Hearts, '2')])
        expect(lowGuards(cards(Suit.Hearts, '9', '6', '4', '3'))).toEqual([
            cards(Suit.Hearts, '3', '4')
        ])
        expect(lowGuards([...cards(Suit.Spades, '4', '3'), ...cards(Suit.Hearts, 'A')])).toEqual([
            cards(Suit.Spades, '3', '4')
        ])
    })
})
