import { describe, expect, it } from 'vitest'
import { quickOut } from './quickOut.js'

describe('quickOut', () => {
    it('starts and ends where a tween does, never turning back', () => {
        expect(quickOut(0)).toBe(0)
        expect(quickOut(1)).toBe(1)
        const steps = Array.from({ length: 101 }, (_, step) => quickOut(step / 100))
        expect(steps).toEqual(steps.toSorted((a, b) => a - b))
    })

    it('is half the way there within the first seventh of its time', () => {
        expect(quickOut(1 / 7)).toBeGreaterThan(0.5)
        expect(quickOut(0.5)).toBeGreaterThan(0.9)
    })
})
