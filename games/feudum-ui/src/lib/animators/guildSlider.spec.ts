import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InPlace } from '$lib/model/guildSlide.js'
import { GuildSlider } from './guildSlider.svelte.js'

const In = { west: 600, east: 500 }

describe('Contract, Guild and Feast: the boards’ slide', () => {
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

    function slider(reduced = false) {
        const made = new GuildSlider(() => reduced)
        made.slideTo(InPlace)
        return made
    }

    async function after(made: GuildSlider, ms: number) {
        await vi.advanceTimersByTimeAsync(ms)
        return made.drawn.west
    }

    it('a press slides them in over 0.4 s, and where they stand is known at once', async () => {
        const made = slider()
        made.slideTo(In)
        expect(made.standOf('merchant')).toEqual({ x: 600, y: 0, size: 1 })
        expect(made.standOf('monk')).toEqual({ x: -500, y: 0, size: 1 })
        expect(await after(made, 200)).toBeGreaterThan(0)
        expect(made.drawn.west).toBeLessThan(600)
        expect(await after(made, 300)).toBe(600)
        expect(made.drawn.east).toBe(500)
    })

    it('a state shown without a press of this seat’s moves them within 0.2 s', async () => {
        const made = slider()
        let shows = () => {}
        void made.arrives(false, new Promise((resolve) => (shows = resolve)))
        made.slideTo(In)
        shows()
        expect(await after(made, 100)).toBeLessThan(600)
        expect(await after(made, 150)).toBe(600)
        made.slideTo(InPlace)
        expect(await after(made, 250)).toBeGreaterThan(0)
        expect(await after(made, 250)).toBe(0)
    })

    it('a state that arrives and moves nothing leaves the next press its whole slide', async () => {
        const made = slider()
        void made.arrives(false, Promise.resolve())
        await vi.advanceTimersByTimeAsync(50)
        made.slideTo(In)
        expect(await after(made, 250)).toBeLessThan(600)
        expect(await after(made, 250)).toBe(600)
    })

    it('held sideways they shrink on their way in, and grow back on their way out', async () => {
        const made = slider()
        const small = { size: 0.4, down: 200 }
        made.slideTo({ west: -6, east: 500, small: { west: small, east: small } })
        await after(made, 50)
        const part = made.drawn.small?.west.size ?? 0
        expect(part).toBeGreaterThan(0.4)
        expect(part).toBeLessThan(1)
        await after(made, 100)
        expect(made.drawn.small?.west).toEqual(small)
        expect(made.drawn.east).toBeLessThan(499)
        await after(made, 300)
        expect(made.drawn.small?.west).toEqual(small)
        made.slideTo(InPlace)
        expect(await after(made, 200)).toBeLessThan(0)
        expect(await after(made, 250)).toBe(0)
        expect(made.drawn.small?.west.size ?? 1).toBe(1)
    })

    it('reduced motion places them', () => {
        const made = slider(true)
        made.slideTo(In)
        expect(made.drawn).toEqual(In)
    })

    it('a view measured anew on the way changes where they go, not when they arrive', async () => {
        const made = slider()
        made.slideTo(In)
        await after(made, 300)
        made.slideTo({ west: 640, east: 500 })
        expect(await after(made, 200)).toBe(640)
        made.slideTo({ west: 620, east: 480 })
        expect(made.drawn.west).toBe(620)
    })
})
