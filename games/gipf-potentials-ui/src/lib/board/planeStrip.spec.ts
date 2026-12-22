import { describe, expect, it } from 'vitest'
import { planeStrip } from './planeStrip.js'

function cornersOf(path: string) {
    return path
        .slice(1, -1)
        .split('L')
        .map((pair) => {
            const [x, y] = pair.split(',').map(Number)
            return { x, y }
        })
}

function extent(path: string) {
    const corners = cornersOf(path)
    const xs = corners.map((point) => point.x)
    const ys = corners.map((point) => point.y)
    return {
        left: Math.min(...xs),
        right: Math.max(...xs),
        top: Math.min(...ys),
        bottom: Math.max(...ys)
    }
}

describe('planeStrip', () => {
    it('gives one point a round spot, flattened by the tilt', () => {
        expect(extent(planeStrip([{ x: 10, y: 20 }], 5, 0.5))).toEqual({
            left: 5,
            right: 15,
            top: 17.5,
            bottom: 22.5
        })
    })

    it('runs a straight band past each end by its half width', () => {
        const path = planeStrip(
            [
                { x: 0, y: 0 },
                { x: 30, y: 0 },
                { x: 60, y: 0 }
            ],
            10,
            1
        )
        expect(extent(path)).toEqual({ left: -10, right: 70, top: -10, bottom: 10 })
    })

    it('keeps a bent band its width on both sides of the bend', () => {
        const path = planeStrip(
            [
                { x: 0, y: 0 },
                { x: 40, y: 0 },
                { x: 40, y: 40 }
            ],
            10,
            1
        )
        const corners = cornersOf(path)
        expect(corners).toContainEqual({ x: 30, y: 10 })
        expect(extent(path)).toEqual({ left: -10, right: 50, top: -10, bottom: 50 })
    })
})
