// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { type Hex, linkFrom, neighborAt } from '@tabletop/cannes'
import { barOf, boxAround, boxClearOf, type Corners, edgePath, hexCenter } from './geometry.js'

const ORIGIN: Hex = { q: 0, r: 0 }
const edges = (hexes: Hex[]) => edgePath(hexes).split('M').length - 1

describe('the line around hexes', () => {
    it('leaves out the seams between them', () => {
        const east = neighborAt(ORIGIN, 0)
        expect(edges([ORIGIN])).toBe(6)
        expect(edges([ORIGIN, east])).toBe(10)
        expect(edges([ORIGIN, east, neighborAt(ORIGIN, 1)])).toBe(12)
    })
})

describe('a rod', () => {
    it('lies midway between two hexes, whichever of them it is named from', () => {
        const east = neighborAt(ORIGIN, 0)
        const bar = barOf(linkFrom(ORIGIN, 0))
        expect(bar).toEqual(barOf(linkFrom(east, 3)))
        expect(bar.middle.x).toBeCloseTo(hexCenter(east).x / 2)
    })
})

describe('room beside the corners of the map', () => {
    const row = Array.from({ length: 5 }, (_, q) => ({ q, r: 0 }))
    const box = boxAround(row, 0)
    const corners: Corners = { left: { width: 50, height: 110 }, right: { width: 80, height: 60 } }

    it('is not needed where nothing lies under them', () => {
        expect(boxClearOf(corners, row, box, { width: 400, height: 400 }, 1)).toEqual(box)
    })

    it('leaves the middle of every hex free where one would lie under them', () => {
        const stage = { width: 400, height: 150 }
        const placed = boxClearOf(corners, row, box, stage, 1)
        const scale = Math.min(stage.width / placed.width, stage.height / placed.height, 1)
        const left = (stage.width - placed.width * scale) / 2 - placed.x * scale
        const top = (stage.height - placed.height * scale) / 2 - placed.y * scale
        expect(placed).not.toEqual(box)
        for (const { x, y } of row.map(hexCenter)) {
            const middle = { x: left + x * scale, y: top + y * scale }
            expect(middle.y > corners.left.height || middle.x > corners.left.width).toBe(true)
            expect(
                middle.y > corners.right.height || middle.x < stage.width - corners.right.width
            ).toBe(true)
        }
    })

    it('is not given before the map has a size', () => {
        expect(boxClearOf(corners, row, box, { width: 0, height: 0 }, 1)).toEqual(box)
    })
})
