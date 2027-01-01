import { describe, expect, it } from 'vitest'
import { seatsAhead } from './leaders.js'

const seats = (...scores: number[]) =>
    scores.map((score, index) => ({ playerId: `p${index + 1}`, score }))

describe('R-6 the seats ahead', () => {
    it('nobody while every score is 0, as when a game begins', () => {
        expect(seatsAhead(seats(0, 0, 0))).toEqual([])
        expect(seatsAhead([])).toEqual([])
    })

    it('every seat level with the top once any score is not 0', () => {
        expect(seatsAhead(seats(4, 7, 7))).toEqual(['p2', 'p3'])
        expect(seatsAhead(seats(3, 3))).toEqual(['p1', 'p2'])
    })

    it('a 0 is ahead of a loss', () => {
        expect(seatsAhead(seats(-2, 0, -1))).toEqual(['p2'])
    })
})
