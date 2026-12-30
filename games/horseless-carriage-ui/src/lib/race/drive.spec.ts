import { describe, expect, it } from 'vitest'
import { driveOf } from './drive.js'

const wayAfter = (share: number, seconds: number) => {
    const { duration, ease } = driveOf(share)
    return share * ease(Math.min(1, seconds / duration))
}

describe('driveOf', () => {
    it.each([0.01, 0.2, 0.33, 0.34, 0.7, 1])(
        'takes a car all of %d of the way, forward',
        (share) => {
            const { ease } = driveOf(share)
            const ways = Array.from({ length: 101 }, (_, step) => ease(step / 100))
            expect(ways[0]).toBeCloseTo(0)
            expect(ways[100]).toBeCloseTo(1)
            ways.slice(1).forEach((way, index) => {
                expect(way).toBeGreaterThan(ways[index])
                expect(way - ways[index]).toBeLessThan(0.03)
            })
        }
    )

    it('keeps the cars level until the first one brakes', () => {
        for (const seconds of [0.2, 0.6, 1]) {
            expect(wayAfter(0.7, seconds)).toBeCloseTo(wayAfter(1, seconds))
        }
    })

    it('stops the cars in the order of how far they go', () => {
        const stops = [0, 0.1, 0.4, 0.8, 1].map((share) => driveOf(share).duration)
        expect(stops).toEqual(stops.toSorted((a, b) => a - b))
        expect(stops[0]).toBe(0)
        expect(stops[4]).toBeCloseTo(2.6)
    })
})
