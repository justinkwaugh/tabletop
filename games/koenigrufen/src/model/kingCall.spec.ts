import { describe, expect, it } from 'vitest'
import { Suit, Suits } from '../components/cards.js'
import { callableKings, FourthKing, isCalledKing } from './kingCall.js'

describe('calling a king', () => {
    it('offers every king, and "the fourth king" only to a declarer holding exactly three', () => {
        const three = ['hearts-K', 'diamonds-K', 'spades-K', 'trump-5']
        expect(callableKings(['hearts-K', 'trump-5'], true)).toEqual([...Suits])
        expect(callableKings(three, true)).toEqual([...Suits, FourthKing])
        expect(callableKings([...three, 'clubs-K'], true)).toEqual([...Suits])
    })

    it('offered only kings declarer does not hold before ruleset 3', () => {
        expect(callableKings(['hearts-K', 'trump-5'], false)).toEqual([
            Suit.Diamonds,
            Suit.Spades,
            Suit.Clubs
        ])
        expect(callableKings(['hearts-K', 'diamonds-K', 'spades-K'], false)).toEqual([
            Suit.Clubs,
            FourthKing
        ])
        expect(callableKings(['hearts-K', 'diamonds-K', 'spades-K', 'clubs-K'], false)).toEqual([])
    })

    it('recognises the called king: the named one, or after "the fourth king" any king not declarer’s', () => {
        expect(isCalledKing(Suit.Clubs, 'clubs-K', false)).toBe(true)
        expect(isCalledKing(Suit.Clubs, 'hearts-K', false)).toBe(false)
        expect(isCalledKing(FourthKing, 'clubs-K', false)).toBe(true)
        expect(isCalledKing(FourthKing, 'hearts-K', true)).toBe(false)
        expect(isCalledKing(FourthKing, 'trump-21', false)).toBe(false)
    })
})
