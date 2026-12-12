import type { Point } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { STONE_DEPTH } from './footprint.js'
import { CELL, DIAMOND_REACH, GROOVE_HALF, PIECE_SCALE } from './geometry.js'
import { pointStrip, spaceFace } from './lastMoveShape.js'

describe("a space's face", () => {
    const face = spaceFace()

    it('reaches the grooves along each side', () => {
        const edge = CELL / 2 - GROOVE_HALF
        expect(Math.max(...face.map((point) => point.x))).toBeCloseTo(edge)
        expect(Math.min(...face.map((point) => point.y))).toBeCloseTo(-edge)
    })

    it("stops at each corner's diamond", () => {
        expect(face).toHaveLength(8)
        for (const point of face) {
            const fromCorner = CELL - Math.abs(point.x) - Math.abs(point.y)
            expect(fromCorner).toBeCloseTo(DIAMOND_REACH)
        }
    })
})

describe("a point's tile", () => {
    const extent = (outline: Point[]) => ({
        left: Math.min(...outline.map((point) => point.x)),
        right: Math.max(...outline.map((point) => point.x)),
        down: Math.min(...outline.map((point) => point.y)),
        up: Math.max(...outline.map((point) => point.y))
    })
    const tile = extent(pointStrip())

    it('stands clear of a square stone and of the next point', () => {
        expect(tile.right).toBeGreaterThan((STONE_DEPTH.square * PIECE_SCALE) / 2)
        expect(tile.right).toBeLessThan(CELL / 2)
        expect(tile.left).toBeCloseTo(-tile.right)
        expect(tile.up).toBeCloseTo(tile.right)
        expect(tile.down).toBeCloseTo(-tile.right)
    })

    it('stretches into one strip along a move', () => {
        const strip = extent(pointStrip({ x: 0, y: -2 * CELL }))
        expect(strip.left).toBeCloseTo(tile.left)
        expect(strip.right).toBeCloseTo(tile.right)
        expect(strip.up).toBeCloseTo(tile.up)
        expect(strip.down).toBeCloseTo(tile.down - 2 * CELL)
    })
})
