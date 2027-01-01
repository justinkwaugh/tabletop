import { describe, expect, it } from 'vitest'
import { pressRight } from './chipPress.js'

describe('Contract, Pick conventions: how far a red cross’s press runs past it', () => {
    const cross = { x: 100, y: 100, width: 30, height: 30 }
    const good = { x: 140, y: 98, width: 34, height: 34 }

    it('stops halfway to what stands beside it, so a press on that is never a turning down', () => {
        expect(cross.x + 15 + pressRight(cross, 31, [good])).toBe(135)
    })

    it('runs its whole way where nothing is beside it, or only further off', () => {
        expect(pressRight(cross, 31, [])).toBe(31)
        expect(pressRight(cross, 31, [{ ...good, y: 200 }])).toBe(31)
        expect(pressRight(cross, 31, [{ ...good, x: 40 }])).toBe(31)
        expect(pressRight(cross, 31, [{ ...good, x: 200 }])).toBe(31)
    })
})
