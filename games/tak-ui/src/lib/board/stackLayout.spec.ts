import { describe, expect, it } from 'vitest'
import { STACK_STEP } from './geometry.js'
import { stoneStep } from './stackLayout.js'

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
