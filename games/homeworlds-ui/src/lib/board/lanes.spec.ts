import { describe, expect, it } from 'vitest'
import type { Point } from '@tabletop/common'
import { inside, laneRoutes } from './lanes.js'

function ring(x: number, y: number, radius = 30): Point[] {
    return Array.from({ length: 16 }, (_, index) => {
        const angle = (index / 16) * Math.PI * 2
        return { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius }
    })
}

function system(id: number, x: number, y: number) {
    return { id, x, y, outline: ring(x, y) }
}

describe('lane routes', () => {
    it('run from ring to ring, not into the systems they join', () => {
        const from = system(1, 0, 0)
        const to = system(2, 200, 0)
        const [route] = laneRoutes([from, to], [[1, 2]])
        const points = route!.points
        expect(points.length).toBeGreaterThan(2)
        expect(Math.hypot(points[0]!.x, points[0]!.y)).toBeCloseTo(30, 0)
        expect(Math.hypot(points.at(-1)!.x - 200, points.at(-1)!.y)).toBeCloseTo(30, 0)
        expect(points.some((point) => inside(from.outline, point))).toBe(false)
        expect(points.some((point) => inside(to.outline, point))).toBe(false)
    })

    it('bow round a system standing between the two they join', () => {
        const between = system(3, 150, 0)
        const [route] = laneRoutes([system(1, 0, 0), system(2, 300, 0), between], [[1, 2]])
        expect(route!.points.some((point) => inside(between.outline, point))).toBe(false)
    })

    it('part where two would run side by side', () => {
        const systems = [system(1, 0, 0), system(2, 300, 0), system(3, 300, 40)]
        const [first, second] = laneRoutes(systems, [
            [1, 2],
            [1, 3]
        ])
        const middle = (points: Point[]) => points[Math.floor(points.length / 2)]!
        const a = middle(first!.points)
        const b = middle(second!.points)
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(20)
    })
})
