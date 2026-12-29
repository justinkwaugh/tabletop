import { describe, expect, it } from 'vitest'
import { fanCorner, fanOutline, type FanCard } from './fanOutline.js'

const CARD: FanCard = { width: 24, height: 40.6, top: 1, pivot: 1.4 }

type Segment = [number, number, number, number]

function segments(stroke: string): Segment[] {
    return [...stroke.matchAll(/M([-\d.]+) ([-\d.]+)L([-\d.]+) ([-\d.]+)/g)].map(
        (match) => match.slice(1).map(Number) as Segment
    )
}

// How far a point lies inside a place turned `turn` degrees, at its nearest edge (negative
// outside).
function depth(x: number, y: number, turn: number): number {
    const cx = CARD.width / 2
    const cy = CARD.top + CARD.height * CARD.pivot
    const angle = (-turn * Math.PI) / 180
    const ux = cx + (x - cx) * Math.cos(angle) - (y - cy) * Math.sin(angle)
    const uy = cy + (x - cx) * Math.sin(angle) + (y - cy) * Math.cos(angle)
    return Math.min(ux, CARD.width - ux, uy - CARD.top, CARD.top + CARD.height - uy)
}

describe('fanOutline', () => {
    it('draws all four edges of a lone place', () => {
        const outline = fanOutline(CARD, [0])
        expect(segments(outline.stroke)).toEqual([
            [0.5, 1.5, 23.5, 1.5],
            [23.5, 1.5, 23.5, 41.1],
            [23.5, 41.1, 0.5, 41.1],
            [0.5, 41.1, 0.5, 1.5]
        ])
        expect(outline.fill).toBe('M0 1L24 1L24 41.6L0 41.6Z')
    })

    it('draws no edge where a later place lies over it', () => {
        const turns = [-30, -18, -6, 6, 18, 30]
        const drawn = segments(fanOutline(CARD, turns).stroke)
        // The last place shows whole, and every place before it loses some of its edges.
        expect(drawn.length).toBeGreaterThan(4)
        for (const [x0, y0, x1, y1] of drawn) {
            const mx = (x0 + x1) / 2
            const my = (y0 + y1) / 2
            // An edge runs half a stroke inside its own place.
            const owner = turns.findLastIndex((turn) => Math.abs(depth(mx, my, turn) - 0.5) < 0.02)
            expect(owner).toBeGreaterThanOrEqual(0)
            for (const turn of turns.slice(owner + 1)) {
                expect(depth(mx, my, turn)).toBeLessThanOrEqual(0.51)
            }
        }
    })

    it('fills each place once', () => {
        expect(fanOutline(CARD, [-6, 6]).fill.match(/M/g)).toHaveLength(2)
    })
})

describe('fanCorner', () => {
    it('is the top right corner of an upright card', () => {
        expect(fanCorner(CARD, 0)).toEqual({ x: 24, y: 1 })
    })

    it('swings right and down as the card turns clockwise', () => {
        const turned = fanCorner(CARD, 30)
        expect(turned.x).toBeGreaterThan(24)
        expect(turned.y).toBeGreaterThan(1)
    })
})
