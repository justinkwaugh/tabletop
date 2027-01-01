import type { BoundingBox } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { GuildBox } from '$lib/utils/boardGeometry.js'
import { countPlaceOf } from './countPlace.js'

const boardOf = (x: number, y: number, height: number): BoundingBox => ({
    x,
    y,
    height,
    width: (height * GuildBox.height) / GuildBox.width
})
const footOf = ({ y, height }: BoundingBox) => y + height
const endOf = ({ x, width }: BoundingBox) => x + width

const Half = 22

describe('R-4.6.1 where a phone’s Rows and Columns stand on a push’s two boards', () => {
    it('on an upright phone over the edge the two share, down over the lower board’s head', () => {
        const upper = boardOf(64, 8, 284)
        const lower = boardOf(64, 302, 284)
        const { at, widest } = countPlaceOf({
            boards: [lower, upper],
            taken: [{ x: 70, y: 420, width: 140, height: 90 }],
            left: 0,
            right: 330
        })
        expect(at.x).toBeCloseTo(upper.x + upper.width / 2)
        expect(at.y - Half).toBeGreaterThan(footOf(upper))
        expect(at.y - Half).toBeLessThan(lower.y + 6)
        expect(widest).toBeGreaterThan(140)
    })

    const first = boardOf(3, 2, 273)
    const second = boardOf(endOf(first) + 10, 2, 273)
    const edge = endOf(first) + 5

    it('held sideways at the boards’ foot, one to either side of the edge they share', () => {
        const taken = [{ x: 10, y: 120, width: 150, height: 85 }]
        const { at } = countPlaceOf({ boards: [first, second], taken, left: 0, right: 404 })
        expect(at.x).toBeCloseTo(edge)
        expect(at.y + Half).toBeLessThan(footOf(first))
        expect(at.y - Half).toBeGreaterThan(205)
    })

    it('on a small phone lower, past the boards’ foot, so they cover no row, and no wider than the boards', () => {
        const small = boardOf(2, 2, 172)
        const other = boardOf(endOf(small) + 10, 2, 172)
        const rows = { x: 4, y: 90, width: 90, height: 45 }
        const { at, widest } = countPlaceOf({
            boards: [small, other],
            taken: [rows],
            left: 2,
            right: 255
        })
        expect(at.y - Half).toBeGreaterThan(footOf(rows))
        expect(at.y + Half).toBeGreaterThan(footOf(small))
        expect(at.x - 5 - widest).toBeGreaterThanOrEqual(2)
        expect(at.x + 5 + widest).toBeLessThanOrEqual(255)
    })
})
