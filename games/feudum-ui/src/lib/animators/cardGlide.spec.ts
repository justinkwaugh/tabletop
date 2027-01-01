import { afterEach, describe, expect, it, vi } from 'vitest'
import { CardReturnMs, endingAt } from './cardGlide.js'

describe('Contract, Playing a card: the way back on Undo', () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('R-X.2 a motion lasts what is left when it starts, so however late that is it ends in time', () => {
        let now = 1000
        vi.spyOn(performance, 'now').mockImplementation(() => now)
        const motion = endingAt(now + CardReturnMs, { css: () => '' })
        // Under load the motion starts a frame or more after it is made.
        now += 50
        expect(motion.duration).toBe(CardReturnMs - 50)
        now += CardReturnMs
        expect(motion.duration).toBe(0)
    })

    it('R-X.2 it keeps the rest of its motion as made', () => {
        const css = () => 'translate: 0 1px;'
        expect(endingAt(0, { css, delay: 0 })).toMatchObject({ css, delay: 0 })
    })
})
