import { afterEach, describe, expect, it } from 'vitest'
import { Major, minorCard, Suit } from '@tabletop/card-territory'
import { cardRules, setCardRules } from './cardRules.js'
import { centreMark } from './centreNumeral.js'
import { indexMark } from './indexFigures.js'

const ACE = minorCard(Suit.Cups, 1)
const KING = minorCard(Suit.Rods, 14)

describe("a minor card's number", () => {
    afterEach(() => {
        delete cardRules.namedValue
    })

    it("is a pip's own, and none on a card the art names", () => {
        expect(indexMark(minorCard(Suit.Coins, 9))).toBe('9')
        expect(indexMark(minorCard(Suit.Coins, 9), 'numerals')).toBe('IX')
        expect(indexMark(Major.Sun)).toBeUndefined()
        expect(indexMark(ACE)).toBeUndefined()
        expect(centreMark(KING)).toBeUndefined()
    })

    it('is what an ace or royalty is worth, where the title says', () => {
        setCardRules({ namedValue: (cardId) => (cardId === ACE ? 1 : 11) })
        expect([indexMark(ACE), indexMark(KING)]).toEqual(['1', '11'])
        expect([centreMark(ACE), centreMark(KING)]).toEqual(['I', 'XI'])
        expect(centreMark(KING, false)).toBeUndefined()
        expect(indexMark(minorCard(Suit.Cups, 10))).toBe('10')
    })
})
