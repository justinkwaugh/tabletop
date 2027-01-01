import { describe, expect, it } from 'vitest'
import { pursePlace } from './pursePlace.js'

const restScale = 0.4

describe('R-6.2 Contract, Game end: where the shillings’ chips stand over the map', () => {
    it.each([
        ['a desk', { width: 1096 }, 5, 0],
        ['a small desk', { width: 900 }, 5, 112],
        ['a tablet', { width: 680 }, 3, 112],
        ['a phone held sideways', { width: 480, hold: 'sideways' as const }, 3, 112]
    ])('five stand clear of the zoom buttons on %s', (_named, room, first, left) => {
        expect(pursePlace({ count: 5, restScale, ...room })).toMatchObject({
            first,
            left
        })
    })

    it('three stand in one row on every device', () => {
        for (const room of [
            { width: 1096 },
            { width: 332, hold: 'upright' as const },
            { width: 480, hold: 'sideways' as const }
        ]) {
            expect(pursePlace({ count: 3, restScale, ...room }).first).toBe(3)
        }
    })

    it('upright they stand at the map’s foot, over the band that has the zoom buttons', () => {
        expect(pursePlace({ count: 5, restScale, width: 332, hold: 'upright' })).toEqual({
            first: 3,
            small: true,
            bottom: 128 * restScale + 8,
            left: 0
        })
    })

    it('a view too narrow for them beside the zoom buttons has them over those', () => {
        for (const room of [{ width: 424 }, { width: 340, hold: 'sideways' as const }]) {
            expect(pursePlace({ count: 5, restScale, ...room })).toEqual({
                first: 3,
                small: true,
                bottom: 52,
                left: 0
            })
        }
    })
})
