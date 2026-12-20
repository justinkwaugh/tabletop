import { describe, expect, it } from 'vitest'
import { endingTallies } from './endingTallies.js'

describe('endingTallies', () => {
    it('shows only the points when they decide', () => {
        expect(
            endingTallies(
                { points: 7, islands: 1, bridges: 2 },
                { points: 5, islands: 3, bridges: 4 }
            )
        ).toEqual([{ kind: 'points', first: 7, second: 5, decides: true }])
    })

    it('runs on to the count that breaks the tie', () => {
        expect(
            endingTallies(
                { points: 4, islands: 2, bridges: 5 },
                { points: 4, islands: 2, bridges: 3 }
            )
        ).toEqual([
            { kind: 'points', first: 4, second: 4, decides: false },
            { kind: 'islands', first: 2, second: 2, decides: false },
            { kind: 'bridges', first: 5, second: 3, decides: true }
        ])
    })

    it('shows every count, none deciding, on a draw', () => {
        const even = { points: 4, islands: 2, bridges: 3 }
        expect(endingTallies(even, even).map((tally) => tally.decides)).toEqual([
            false,
            false,
            false
        ])
    })
})
