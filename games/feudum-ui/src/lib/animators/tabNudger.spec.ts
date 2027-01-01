import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { spaceTarget, type BoardTarget } from '$lib/model/boardOffer.js'
import { TabNudger } from './tabNudger.svelte.js'

const Tab = spaceTarget('space.forest.1')
const at = (nudge: number) => new Map<BoardTarget, number>([[Tab, nudge]])

describe('Contract, Pick conventions: a cost tab’s way into the view and back', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        vi.stubGlobal('requestAnimationFrame', (frame: (at: number) => void) =>
            setTimeout(() => frame(performance.now()), 16)
        )
    })
    afterEach(() => {
        vi.unstubAllGlobals()
        vi.useRealTimers()
    })

    it('one nudged as it is first drawn stands there at once', () => {
        const nudger = new TabNudger(() => false)
        nudger.place([Tab], at(40))
        expect(nudger.of(Tab)).toBe(40)
    })

    it('one nudged already keeps with the table, with no lag', () => {
        const nudger = new TabNudger(() => false)
        nudger.place([Tab], at(40))
        nudger.place([Tab], at(33))
        expect(nudger.of(Tab)).toBe(33)
    })

    it('one that starts or stops being nudged is eased there', async () => {
        const nudger = new TabNudger(() => false)
        nudger.place([Tab], new Map())
        nudger.place([Tab], at(40))
        expect(nudger.of(Tab)).toBe(0)
        await vi.advanceTimersByTimeAsync(80)
        expect(nudger.of(Tab)).toBeGreaterThan(0)
        expect(nudger.of(Tab)).toBeLessThan(40)
        await vi.advanceTimersByTimeAsync(200)
        expect(nudger.of(Tab)).toBe(40)
        nudger.place([Tab], new Map())
        expect(nudger.of(Tab)).toBe(40)
        await vi.advanceTimersByTimeAsync(300)
        expect(nudger.of(Tab)).toBe(0)
    })

    it('one lit again after none were stands there at once', () => {
        const nudger = new TabNudger(() => false)
        nudger.place([Tab], new Map())
        nudger.place([], new Map())
        nudger.place([Tab], at(40))
        expect(nudger.of(Tab)).toBe(40)
    })

    it('with less motion asked for it is there at once', async () => {
        const nudger = new TabNudger(() => true)
        nudger.place([Tab], new Map())
        nudger.place([Tab], at(40))
        await vi.advanceTimersByTimeAsync(0)
        expect(nudger.of(Tab)).toBe(40)
    })
})
