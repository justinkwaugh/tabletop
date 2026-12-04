import { describe, expect, it } from 'vitest'
import { PRAIRIE_MAP } from '@tabletop/prairie-railroads'
import { boardLayout } from './boardLayout.js'
import { oneWayArrow } from './mapGeometry.js'

describe('a one-way segment’s arrow', () => {
    const tail = { x: 0, y: 0 }
    const head = { x: 100, y: 0 }

    it('points from the tail towards the other end, nearer the tail', () => {
        const [tip, left, right] = oneWayArrow(tail, head)
        expect(tip.x).toBeGreaterThan(left.x)
        expect(left.x).toBe(right.x)
        expect(tip.x).toBeLessThan(50)
        expect(left.y).toBe(-right.y)
    })

    it('turns round when the segment is one way from its other end', () => {
        const [tip, left] = oneWayArrow(head, tail)
        expect(tip.x).toBeLessThan(left.x)
        expect(tip.x).toBeGreaterThan(50)
    })

    it('sits on the segment of every one-way link the map draws', () => {
        const layout = boardLayout(PRAIRIE_MAP)
        const oneWays = PRAIRIE_MAP.links.filter((trackLink) => trackLink.oneWayFrom)
        expect(oneWays.length).toBeGreaterThan(0)
        for (const trackLink of oneWays) {
            const placed = layout.links[trackLink.id]
            const from = trackLink.oneWayFrom === trackLink.ends[0] ? placed.from : placed.to
            const to = from === placed.from ? placed.to : placed.from
            const [tip] = oneWayArrow(from, to)
            const cross = (tip.x - from.x) * (to.y - from.y) - (tip.y - from.y) * (to.x - from.x)
            expect(Math.abs(cross)).toBeLessThan(1e-6)
        }
    })
})

describe('a segment’s cube circle', () => {
    it('sits at the midpoint between its two places on every segment, Newton–Wichita and Pratt–Belvidere among them', () => {
        const layout = boardLayout(PRAIRIE_MAP)
        const linkIds = PRAIRIE_MAP.links.map((trackLink) => trackLink.id)
        expect(linkIds).toEqual(expect.arrayContaining(['newton-wichita', 'belvidere-pratt']))
        for (const trackLink of PRAIRIE_MAP.links) {
            const [from, to] = trackLink.ends.map((cityId) => layout.cities[cityId])
            expect(layout.links[trackLink.id].cube).toEqual({
                x: (from.x + to.x) / 2,
                y: (from.y + to.y) / 2
            })
        }
    })
})
