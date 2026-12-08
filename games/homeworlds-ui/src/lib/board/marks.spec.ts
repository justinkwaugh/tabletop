import { describe, expect, it } from 'vitest'
import type { Point } from '@tabletop/common'
import { PyramidSize } from '@tabletop/homeworlds'
import { roundedOutline, shipFootprint, starFootprint } from './marks.js'
import { slantHeight } from './pyramid.js'

function distanceToSegment(point: Point, a: Point, b: Point): number {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const along = Math.max(
        0,
        Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy))
    )
    return Math.hypot(point.x - (a.x + along * dx), point.y - (a.y + along * dy))
}

function distanceToShape(point: Point, shape: Point[]): number {
    return Math.min(
        ...shape.map((corner, index) =>
            distanceToSegment(point, corner, shape[(index + 1) % shape.length])
        )
    )
}

describe('a mark round a piece', () => {
    it.each([
        ['a ship', shipFootprint({ x: 10, y: -4 }, PyramidSize.Large, 0.7)],
        ['a star', starFootprint({ x: -3, y: 8 }, PyramidSize.Small, 0.3)]
    ])('keeps its margin from %s all the way round', (_, footprint) => {
        for (const point of roundedOutline(footprint, 7)) {
            expect(distanceToShape(point, footprint)).toBeCloseTo(7, 6)
        }
    })

    it("points a ship's triangle along its heading", () => {
        const [, , tip] = shipFootprint({ x: 0, y: 0 }, PyramidSize.Medium, Math.PI / 2)
        expect(tip.x).toBeCloseTo(slantHeight(PyramidSize.Medium) / 2, 6)
        expect(tip.y).toBeCloseTo(0, 6)
    })
})
