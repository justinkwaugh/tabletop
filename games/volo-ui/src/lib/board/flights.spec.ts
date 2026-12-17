import { describe, expect, it } from 'vitest'
import { flightMark, leadingIndex, lineEnds, pointsBetween, sameLine } from './flights.js'

// Clockwise from north: N, NE, SE, S, SW, NW.
const NE = 1
const SW = 4
const N = 0

const LINE = [
    { q: 3, r: -2 },
    { q: 4, r: -3 },
    { q: 5, r: -4 }
]

describe('flights', () => {
    it('leads a line in file with the bird furthest along the way it flies', () => {
        expect(leadingIndex({ line: LINE, direction: NE, distance: 1 })).toBe(2)
        expect(leadingIndex({ line: LINE, direction: SW, distance: 1 })).toBe(0)
    })

    it('marks a flight where its leading bird lands', () => {
        expect(flightMark({ line: LINE, direction: SW, distance: 2 })).toEqual({ q: 1, r: 0 })
        expect(flightMark({ line: [{ q: 5, r: 0 }], direction: N, distance: 3 })).toEqual({
            q: 5,
            r: -3
        })
    })

    it('finds the points from one end of a straight line to the other', () => {
        expect(pointsBetween(LINE[0], LINE[2])).toEqual(LINE)
        expect(pointsBetween(LINE[2], LINE[0])).toEqual(LINE.toReversed())
        expect(pointsBetween(LINE[0], LINE[0])).toEqual([LINE[0]])
        expect(pointsBetween({ q: 0, r: -1 }, { q: 1, r: 1 })).toBeUndefined()
    })

    it('takes a line the same whichever end it starts from', () => {
        expect(sameLine(LINE, LINE.toReversed())).toBe(true)
        expect(sameLine(LINE, LINE.slice(1))).toBe(false)
        expect(lineEnds(LINE)).toEqual([LINE[0], LINE[2]])
        expect(lineEnds([LINE[1]])).toEqual([LINE[1]])
    })
})
