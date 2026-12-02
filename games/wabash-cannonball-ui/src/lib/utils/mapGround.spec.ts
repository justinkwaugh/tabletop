import { describe, expect, it } from 'vitest'
import { HexKind, MAP_HEXES } from '@tabletop/wabash-cannonball'
import { HEX_RADIUS, hexCenter } from './boardGeometry.js'
import { INDUSTRIAL_HATCH, dimPath, hatchPath, industrialHatchPath } from './mapGround.js'

type Segment = { from: [number, number]; to: [number, number] }

function segments(path: string): Segment[] {
    return [...path.matchAll(/M(-?[\d.]+) (-?[\d.]+)L(-?[\d.]+) (-?[\d.]+)/g)].map((match) => ({
        from: [Number(match[1]), Number(match[2])],
        to: [Number(match[3]), Number(match[4])]
    }))
}

describe('hatch', () => {
    it('draws one path of lines running down to the right, each cut to the shape', () => {
        const square = [
            { x: 0, y: 0 },
            { x: 20, y: 0 },
            { x: 20, y: 20 },
            { x: 0, y: 20 }
        ]
        const path = hatchPath(square, 5)
        const lines = segments(path)
        expect(path).toMatch(/^(M[^M]+)+$/)
        expect(lines.length).toBeGreaterThan(5)
        for (const { from, to } of lines) {
            expect(to[0] - from[0]).toBeCloseTo(to[1] - from[1], 0)
            for (const [x, y] of [from, to]) {
                expect(x).toBeGreaterThanOrEqual(-0.05)
                expect(x).toBeLessThanOrEqual(20.05)
                expect(y).toBeGreaterThanOrEqual(-0.05)
                expect(y).toBeLessThanOrEqual(20.05)
            }
        }
    })

    it('hatches every industrial city inside its hex, and nothing else', () => {
        const industrial = MAP_HEXES.filter((hex) => hex.kind === HexKind.IndustrialCity)
        const lines = segments(industrialHatchPath())
        expect(lines.length).toBeGreaterThan(industrial.length * 8)
        for (const { from, to } of lines) {
            const mid = { x: (from[0] + to[0]) / 2, y: (from[1] + to[1]) / 2 }
            const home = industrial.find((hex) => {
                const centre = hexCenter(hex)
                return Math.hypot(mid.x - centre.x, mid.y - centre.y) < HEX_RADIUS
            })
            expect(home, `${mid.x},${mid.y}`).toBeDefined()
            if (!home) continue
            const centre = hexCenter(home)
            for (const [x, y] of [from, to]) {
                expect(Math.hypot(x - centre.x, y - centre.y)).toBeLessThanOrEqual(
                    HEX_RADIUS - INDUSTRIAL_HATCH.inset + 0.1
                )
            }
        }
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
