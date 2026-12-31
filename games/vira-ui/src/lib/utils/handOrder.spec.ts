import { describe, expect, it } from 'vitest'
import { Suit } from '@tabletop/vira'
import { handRows, sortHand } from './handOrder.js'

const Hand = ['hearts-2', 'spades-A', 'clubs-10', 'hearts-K', 'diamonds-3', 'spades-4']

describe('sortHand', () => {
    it('groups the suits, black and red in turn, each from low to high', () => {
        expect(sortHand(Hand, undefined, false)).toEqual([
            'spades-4',
            'spades-A',
            'hearts-2',
            'hearts-K',
            'clubs-10',
            'diamonds-3'
        ])
    })

    it('puts the trumps last, and runs high to low when asked', () => {
        expect(sortHand(Hand, Suit.Spades, true)).toEqual([
            'hearts-K',
            'hearts-2',
            'clubs-10',
            'diamonds-3',
            'spades-A',
            'spades-4'
        ])
    })
})

describe('handRows', () => {
    const suitOf = (suit: Suit, count: number) =>
        Array.from({ length: count }, (_, index) => `${suit}-${index + 2}`)

    it('keeps a hand within the limit in one row', () => {
        expect(handRows(Hand, 6)).toEqual([Hand])
        expect(handRows(Hand)).toEqual([Hand])
        expect(handRows([], 6)).toEqual([[]])
    })

    it('parts a longer hand between the two suits nearest its middle', () => {
        const spades = suitOf(Suit.Spades, 5)
        const hearts = suitOf(Suit.Hearts, 6)
        const clubs = suitOf(Suit.Clubs, 9)
        expect(handRows([...spades, ...hearts, ...clubs], 16)).toEqual([
            [...spades, ...hearts],
            clubs
        ])
    })

    it('parts a suit in the middle where a row would pass the limit', () => {
        const hand = [...suitOf(Suit.Spades, 2), ...suitOf(Suit.Hearts, 9)]
        expect(handRows(hand, 8).map((row) => row.length)).toEqual([6, 5])
    })
})
