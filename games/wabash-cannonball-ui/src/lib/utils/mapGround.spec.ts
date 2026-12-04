import { describe, expect, it } from 'vitest'
import { MAP_HEXES } from '@tabletop/wabash-cannonball'
import { hexCenter, hexCorners } from './boardGeometry.js'
import { dimPath, mapOutlinePath } from './mapGround.js'

type Segment = { from: [number, number]; to: [number, number] }

function segments(path: string): Segment[] {
    return [...path.matchAll(/M(-?[\d.]+) (-?[\d.]+)L(-?[\d.]+) (-?[\d.]+)/g)].map((match) => ({
        from: [Number(match[1]), Number(match[2])],
        to: [Number(match[3]), Number(match[4])]
    }))
}

describe('the map’s outline', () => {
    // Every hex edge, by its two ends, as the outline path writes them.
    function edgeKey(from: [number, number], to: [number, number]): string {
        return [from.join(' '), to.join(' ')].sort().join('|')
    }

    it('rules every outer hex edge once and no edge two hexes share', () => {
        const counts = new Map<string, number>()
        for (const hex of MAP_HEXES) {
            const corners = hexCorners(hexCenter(hex)).map(
                (point) =>
                    [Number(point.x.toFixed(1)), Number(point.y.toFixed(1))] as [number, number]
            )
            corners.forEach((from, index) => {
                const key = edgeKey(from, corners[(index + 1) % corners.length])
                counts.set(key, (counts.get(key) ?? 0) + 1)
            })
        }
        const outer = [...counts].filter(([, count]) => count === 1).map(([key]) => key)
        const drawn = segments(mapOutlinePath()).map(({ from, to }) => edgeKey(from, to))
        expect(drawn.toSorted()).toEqual(outer.toSorted())
        // A closed ring round the map: every corner on it meets exactly two of its edges.
        const ends = new Map<string, number>()
        for (const { from, to } of segments(mapOutlinePath())) {
            for (const end of [from.join(' '), to.join(' ')])
                ends.set(end, (ends.get(end) ?? 0) + 1)
        }
        expect([...ends.values()].every((count) => count === 2)).toBe(true)
    })
})

describe('the dim layer', () => {
    // Each closed hex of the path, by its centre.
    function hexesIn(path: string): { x: number; y: number }[] {
        return [...path.matchAll(/M([^Z]+)Z/g)].map((match) => {
            const points = [...match[1].matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((point) => ({
                x: Number(point[1]),
                y: Number(point[2])
            }))
            expect(points).toHaveLength(6)
            return {
                x: points.reduce((sum, point) => sum + point.x, 0) / 6,
                y: points.reduce((sum, point) => sum + point.y, 0) / 6
            }
        })
    }

    it('covers every land hex that is not a pick, each whole, and no pick', () => {
        const picks = ['cleveland', 'c09r02']
        const dimmed = hexesIn(dimPath(picks))
        expect(dimmed).toHaveLength(MAP_HEXES.length - picks.length)
        const near = (a: { x: number; y: number }, b: { x: number; y: number }) =>
            Math.hypot(a.x - b.x, a.y - b.y) < 0.2
        for (const hex of MAP_HEXES) {
            const covered = dimmed.some((centre) => near(centre, hexCenter(hex)))
            expect(covered, hex.id).toBe(!picks.includes(hex.id))
        }
    })

    it('is one path with no hex twice', () => {
        const path = dimPath([])
        const dimmed = hexesIn(path)
        expect(dimmed).toHaveLength(MAP_HEXES.length)
        expect(
            new Set(dimmed.map((centre) => `${centre.x.toFixed(1)},${centre.y.toFixed(1)}`)).size
        ).toBe(MAP_HEXES.length)
    })
})
