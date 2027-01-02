import { describe, expect, it } from 'vitest'
import { Major, minorCard, Suit, TAROT_CARDS } from '@tabletop/card-territory'
import { centreMark, numeralPlace, numeralSpot, printedCover } from './centreNumeral.js'
import { cardArt } from './squareCut.js'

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

    it('has every printed numeral hidden, wherever its art lies on the card', () => {
        const numbered = TAROT_CARDS.filter((cardId) => centreMark(cardId) !== undefined)
        expect(numbered).toHaveLength(22 + 36)
        const tall = { width: 140, height: 240 }
        const tile = { width: 172, height: 172 }
        const coverOn = (cardId: number, { width, height }: typeof tall) =>
            printedCover(cardId, cardArt(cardId, width, height))
        for (const cardId of numbered) {
            const cover = coverOn(cardId, tall)
            expect(cover?.y).toBeGreaterThan(-tall.height / 2)
            expect(cover?.y).toBeLessThan(-tall.height / 2 + 15)
        }
        // A square tile's cut leaves most printed numerals out, but not all of this one.
        const five = coverOn(minorCard(Suit.Coins, 5), tile)
        expect((five?.y ?? 0) + (five?.height ?? 0)).toBeGreaterThan(-tile.height / 2)
        expect(coverOn(minorCard(Suit.Cups, 1), tall)).toBeUndefined()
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
