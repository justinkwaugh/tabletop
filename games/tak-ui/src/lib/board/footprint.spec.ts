import { describe, expect, it } from 'vitest'
import { squeezeClip } from './footprint.js'

const points = (path: string) =>
    [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))

describe('the cut of a squeezed top stone', () => {
    it('reaches no wider on a shaped stone than on a square one', () => {
        const width = (shape: 'square' | 'trapezoid' | 'd') => {
            const xs = points(squeezeClip(shape, 0, 1, -100)).map((p) => p.x)
            return Math.max(...xs) - Math.min(...xs)
        }
        // Within the outlines' sampling, one point every 5°.
        for (const shape of ['trapezoid', 'd'] as const) {
            expect(Math.abs(width(shape) - width('square'))).toBeLessThan(1)
        }
    })

    it("runs along a square stone's near bottom edge, raised by the squeeze", () => {
        const clip = points(squeezeClip('square', 0, 0.75, 10))
        expect(Math.max(...clip.map((p) => p.y))).toBeCloseTo(29 * 0.75 - 10, 1)
        expect(Math.max(...clip.map((p) => p.x))).toBeCloseTo(29, 1)
    })

    it("follows a shaped stone's long near side, wherever it is turned", () => {
        const near = points(squeezeClip('trapezoid', 0, 1, 0))
        const turned = points(squeezeClip('trapezoid', Math.PI, 1, 0))
        // The long side near: wide at the bottom of the cut; turned half round, narrow there.
        const widthAt = (clip: { x: number; y: number }[], y: number) => {
            const row = clip.filter((p) => Math.abs(p.y - y) < 0.5)
            return Math.max(...row.map((p) => p.x)) - Math.min(...row.map((p) => p.x))
        }
        expect(widthAt(near, 22)).toBeGreaterThan(widthAt(turned, 22))
    })
})
