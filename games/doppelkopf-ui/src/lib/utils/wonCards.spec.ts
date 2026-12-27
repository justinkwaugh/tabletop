import { describe, expect, it } from 'vitest'
import { Side } from '@tabletop/doppelkopf'
import { caughtFoxes, silentHochzeitKnown, wonCardCount } from './wonCards.js'

const trick = (winnerId: string) => ({
    winnerId,
    plays: ['a', 'b', 'c', 'd'].map((playerId) => ({ playerId, cardId: 'clubs-9-1' }))
})
const tricks = [trick('a'), trick('b'), trick('a')]

describe('the cards in a player’s pile', () => {
    it('are those of every trick they won', () => {
        expect(wonCardCount({ tricks }, 'a', false)).toBe(8)
        expect(wonCardCount({ tricks }, 'b', false)).toBe(4)
        expect(wonCardCount({ tricks }, 'c', false)).toBe(0)
    })

    it('leave out a trick still kept on the table', () => {
        expect(wonCardCount({ tricks }, 'a', true)).toBe(4)
        const led = { leaderId: 'a', plays: [{ playerId: 'a', cardId: 'clubs-A-1' }] }
        expect(wonCardCount({ tricks, trick: led }, 'a', true)).toBe(8)
    })
})

describe('the foxes a player caught', () => {
    const foxTrick = (winnerId: string, foxBy: string) => ({
        winnerId,
        plays: ['a', 'b', 'c', 'd'].map((playerId) => ({
            playerId,
            cardId: playerId === foxBy ? 'diamonds-A-1' : 'clubs-9-1'
        }))
    })
    const sides = (known: Record<string, Side>) => (playerId: string) => known[playerId]

    it('are another side’s foxes in their tricks, or foxes of a side not yet known', () => {
        const tricks = [foxTrick('a', 'b'), foxTrick('a', 'c'), foxTrick('a', 'a')]
        const known = sides({ a: Side.Re, b: Side.Kontra, c: Side.Re })
        expect(caughtFoxes({ tricks }, 'a', known, false)).toEqual(['opposing'])
        expect(caughtFoxes({ tricks }, 'a', sides({ a: Side.Re }), false)).toEqual([
            'unknown',
            'unknown'
        ])
        expect(caughtFoxes({ tricks }, 'b', known, false)).toEqual([])
    })

    it('leave out a trick still kept on the table', () => {
        const tricks = [foxTrick('a', 'b')]
        expect(caughtFoxes({ tricks }, 'a', sides({}), true)).toEqual([])
    })
})

describe('a silent Hochzeit', () => {
    const queens = (first: string, second: string) => [
        {
            winnerId: 'a',
            plays: [
                { playerId: first, cardId: 'clubs-Q-1' },
                { playerId: 'x', cardId: 'clubs-9-1' }
            ]
        },
        {
            winnerId: 'a',
            plays: [
                { playerId: second, cardId: 'clubs-Q-2' },
                { playerId: 'x', cardId: 'clubs-9-2' }
            ]
        }
    ]

    it('is known to all once one player has played both Queens of Clubs', () => {
        expect(silentHochzeitKnown({ tricks: queens('b', 'b') }, 'a', [])).toBe(true)
        expect(silentHochzeitKnown({ tricks: queens('b', 'c') }, 'a', [])).toBe(false)
        expect(silentHochzeitKnown({ tricks: queens('b', 'b').slice(0, 1) }, 'a', [])).toBe(false)
    })

    it('is known to its holder from the deal', () => {
        expect(silentHochzeitKnown({ tricks: [] }, 'a', ['clubs-Q-1', 'clubs-Q-2'])).toBe(true)
        expect(
            silentHochzeitKnown({ tricks: queens('a', 'b').slice(0, 1) }, 'a', ['clubs-Q-2'])
        ).toBe(true)
        expect(silentHochzeitKnown({ tricks: [] }, 'a', ['clubs-Q-1'])).toBe(false)
        expect(silentHochzeitKnown({ tricks: [] }, undefined, ['clubs-Q-1', 'clubs-Q-2'])).toBe(
            false
        )
    })
})
