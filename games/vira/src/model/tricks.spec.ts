import { describe, expect, it } from 'vitest'
import { Suit } from '../components/cards.js'
import { legalPlays, trickWinner } from './tricks.js'

describe('legal plays', () => {
    it('must follow suit when able', () => {
        const plays = [{ playerId: 'a', cardId: 'hearts-5' }]
        expect(legalPlays(['hearts-2', 'spades-A'], plays)).toEqual(['hearts-2'])
    })

    it('may trump or discard at will when void', () => {
        const plays = [{ playerId: 'a', cardId: 'hearts-5' }]
        expect(legalPlays(['clubs-2', 'spades-A'], plays)).toEqual(['clubs-2', 'spades-A'])
    })
})

describe('the trick winner', () => {
    const plays = [
        { playerId: 'a', cardId: 'hearts-5' },
        { playerId: 'b', cardId: 'hearts-K' },
        { playerId: 'c', cardId: 'spades-2' }
    ]

    it('is the highest card of the suit led without a trump', () => {
        expect(trickWinner(plays, undefined)).toBe('b')
        expect(trickWinner(plays, Suit.Clubs)).toBe('b')
    })

    it('is the highest trump', () => {
        expect(trickWinner(plays, Suit.Spades)).toBe('c')
    })
})
