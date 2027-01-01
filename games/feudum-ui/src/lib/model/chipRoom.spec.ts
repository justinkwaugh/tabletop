import type { BoundingBox } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { clearShift } from './chipRoom.js'

const board = { x: 100, y: 0, width: 200, height: 300 }
const view = { x: 0, y: 0, width: 400, height: 300 }
const pair: readonly BoundingBox[] = [
    { x: 150, y: 100, width: 40, height: 30 },
    { x: 200, y: 100, width: 40, height: 30 }
]
const shiftPast = (clear: readonly BoundingBox[], within = [board, view]) =>
    clearShift(pair, { clear, within, step: 2 })

describe('Contract, Pick conventions: chips on a grown board move to the nearest clear place', () => {
    it('a pair that stands clear stays', () => {
        expect(shiftPast([])).toEqual({ x: 0, y: 0 })
        // An edge shared is no meeting.
        expect(shiftPast([{ x: 150, y: 130, width: 90, height: 20 }])).toEqual({ x: 0, y: 0 })
    })

    it('a pair over a press moves as one, the shorter way off it', () => {
        expect(shiftPast([{ x: 160, y: 120, width: 60, height: 40 }])).toEqual({ x: 0, y: -10 })
    })

    it('a pair past the board’s edge slides back onto it', () => {
        const shift = clearShift(
            pair.map((box) => ({ ...box, y: -12 })),
            { clear: [], within: [board, view], step: 4 }
        )
        expect(shift).toEqual({ x: 0, y: 12 })
    })

    it('with no clear place on the board it stands beside it, in the view', () => {
        const shift = shiftPast([board])
        const left = 150 + shift.x
        expect(left + 90 <= board.x || left >= board.x + board.width).toBe(true)
        expect(left).toBeGreaterThanOrEqual(0)
    })

    it('with no clear place at all it stays', () => {
        expect(shiftPast([view])).toEqual({ x: 0, y: 0 })
    })
})
