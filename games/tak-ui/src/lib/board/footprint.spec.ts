import { describe, expect, it } from 'vitest'
import { faceOutline, nearBand } from './footprint.js'

const points = (path: string) =>
    [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))

describe('the top face a shadow falls on', () => {
    it("is a square stone's own, foreshortened by the tilt", () => {
        const face = points(faceOutline('square', 0, 0.75))
        expect(Math.max(...face.map((p) => p.x))).toBeCloseTo(29, 1)
        expect(Math.max(...face.map((p) => p.y))).toBeCloseTo(29 * 0.75, 1)
    })

    it("turns with a shaped stone: the trapezoid's long side near, or far half a turn round", () => {
        const widthAt = (rotation: number, y: number) => {
            const row = points(faceOutline('trapezoid', rotation, 1)).filter(
                (p) => Math.abs(p.y - y) < 2
            )
            return Math.max(...row.map((p) => p.x)) - Math.min(...row.map((p) => p.x))
        }
        expect(widthAt(0, 18)).toBeGreaterThan(widthAt(Math.PI, 18))
    })
})

describe('the strip where a stone meets the one under it, seen straight down', () => {
    it("runs the square stone's width along its near edge, no wider", () => {
        const { d, edge } = nearBand('square', 0, 3)
        const strip = points(d)
        expect(edge).toBeCloseTo(29, 1)
        expect(Math.max(...strip.map((p) => p.x))).toBeLessThanOrEqual(29.01)
        expect(Math.min(...strip.map((p) => p.x))).toBeGreaterThanOrEqual(-29.01)
        expect(Math.max(...strip.map((p) => p.y))).toBeCloseTo(32, 1)
    })
})
