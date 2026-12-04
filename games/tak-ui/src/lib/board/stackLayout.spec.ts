import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { pieceColor } from '@tabletop/tak'
import { PIECE_SCALE, STACK_STEP, viewFor } from './geometry.js'
import { stackHeight, stoneStep, wallHeight } from './stackLayout.js'

describe('stone spacing with the stack limit on', () => {
    const stones = (count: number, spread?: number) => ({
        pieces: Array.from({ length: count }, (_, index) => index),
        wall: false,
        spread
    })

    it('keeps a full step up to the cap, and fits a taller stack to the cap', () => {
        expect(stoneStep(stones(6), 6)).toBe(STACK_STEP)
        expect(stoneStep(stones(11), 6)).toBeCloseTo(STACK_STEP / 2)
        expect(stoneStep(stones(11))).toBe(STACK_STEP)
    })

    it('keeps the spacing of the stack a move lifted from, for the hand and what it left', () => {
        expect(stoneStep(stones(3, 11), 6)).toBeCloseTo(STACK_STEP / 2)
        expect(stoneStep(stones(8, 11), 6)).toBeCloseTo(STACK_STEP / 2)
    })
})

describe('a wall', () => {
    // White's stones come first: maple trapezoids when shaped; black's are walnut Ds.
    const white = 0
    const black = Array.from({ length: 100 }, (_, id) => id).find(
        (id) => pieceColor(6, id) === Color.Black
    )!

    it('stands as tall as its stone is deep: square stones deepest, then D, then trapezoid', () => {
        expect(wallHeight(6, white, true)).toBeCloseTo(58 * PIECE_SCALE)
        expect(wallHeight(6, black, true)).toBeCloseTo(58 * PIECE_SCALE)
        expect(wallHeight(6, black, false)).toBeLessThan(wallHeight(6, black, true))
        expect(wallHeight(6, white, false)).toBeLessThan(wallHeight(6, black, false))
    })

    it('tops a stack at its own height', () => {
        const view = viewFor(6, false, 0, false, true)
        const stack = { pieces: [black, white], wall: true }
        for (const square of [true, false]) {
            expect(stackHeight(view, 6, stack, square)).toBeCloseTo(
                STACK_STEP + wallHeight(6, white, square)
            )
        }
    })
})
