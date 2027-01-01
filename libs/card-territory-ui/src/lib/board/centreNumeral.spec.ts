import { describe, expect, it } from 'vitest'
import { Major, minorCard, Suit, TAROT_CARDS } from '@tabletop/card-territory'
import {
    groundBoxes,
    centreMark,
    numeralGround,
    numeralPlace,
    numeralSpot
} from './centreNumeral.js'

describe('a printed numeral drawn larger', () => {
    it('is numbered as the art numbers it', () => {
        expect(centreMark(Major.Fool)).toBe('0')
        expect(centreMark(Major.WheelOfFortune)).toBe('X')
        expect(centreMark(Major.Sun)).toBe('XIX')
        expect(centreMark(Major.World)).toBe('XXI')
        expect(centreMark(minorCard(Suit.Rods, 9))).toBe('IX')
        expect(centreMark(minorCard(Suit.Cups, 1))).toBeUndefined()
        expect(centreMark(minorCard(Suit.Cups, 14))).toBeUndefined()
    })

    it('has a colour of the art to hide every printed numeral with', () => {
        const numbered = TAROT_CARDS.filter((cardId) => centreMark(cardId) !== undefined)
        expect(numbered).toHaveLength(22 + 36)
        expect(numbered.filter((cardId) => numeralGround(cardId) === undefined)).toEqual([])
    })

    it('covers a printed numeral that reaches past it', () => {
        const card = { width: 140, height: 240 }
        const at = numeralPlace(card, 1, 1.9, -35)
        expect(groundBoxes(Major.World, at, card)).toHaveLength(1)
        const [own, printed] = groundBoxes(Major.Temperance, at, card)
        expect(printed?.x).toBeLessThan(own?.x ?? -Infinity)
    })

    it('stands centred, moves over for the coin beside it, and shrinks only to fit', () => {
        expect(numeralSpot(20, 2, { left: -30, right: 60 })).toEqual({ x: 0, font: 20 })
        expect(numeralSpot(40, 2, { left: -30, right: 60 })).toEqual({ x: 10, font: 40 })
        expect(numeralSpot(60, 2, { left: -30, right: 60 })).toEqual({ x: 15, font: 45 })
    })

    it('grows with the numbers, down from where its top stands', () => {
        const card = { width: 140, height: 240 }
        const settled = numeralPlace(card, 1, 1, -35)
        const grown = numeralPlace(card, 2, 1, -35)
        const topOf = ({ middle, font }: typeof settled) => middle - font * 0.35
        expect(grown.font).toBeCloseTo(settled.font * 2)
        expect(topOf(grown)).toBeCloseTo(topOf(settled))
    })
})
