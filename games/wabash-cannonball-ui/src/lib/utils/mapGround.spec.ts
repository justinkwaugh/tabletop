import { describe, expect, it } from 'vitest'
import { HexKind, MAP_HEXES } from '@tabletop/wabash-cannonball'
import { HEX_RADIUS, hexCenter } from './boardGeometry.js'
import { INDUSTRIAL_HATCH, hatchPath, industrialHatchPath } from './mapGround.js'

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
