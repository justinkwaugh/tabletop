import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RefusedSeconds, RefusedPress } from './refusedPress.svelte.js'
import { pawnTarget, spaceTarget } from './boardOffer.js'

describe('RefusedPress (contract: Pick conventions)', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('a refused target is marked, then clears by itself', () => {
        const refusals = new RefusedPress()
        const pinned = pawnTarget('p1', 1)
        expect(refusals.target).toBeUndefined()
        refusals.refuse(pinned)
        expect(refusals.target).toBe(pinned)
        vi.advanceTimersByTime(RefusedSeconds * 1000 - 1)
        expect(refusals.target).toBe(pinned)
        vi.advanceTimersByTime(1)
        expect(refusals.target).toBeUndefined()
    })

    it('a second refusal moves the mark and starts its time again', () => {
        const refusals = new RefusedPress()
        refusals.refuse(pawnTarget('p1', 1))
        vi.advanceTimersByTime(RefusedSeconds * 500)
        refusals.refuse(spaceTarget('space.desert.1'))
        vi.advanceTimersByTime(RefusedSeconds * 500)
        expect(refusals.target).toBe(spaceTarget('space.desert.1'))
        vi.advanceTimersByTime(RefusedSeconds * 500)
        expect(refusals.target).toBeUndefined()
    })
})
