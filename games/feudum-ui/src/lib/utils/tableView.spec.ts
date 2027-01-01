import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onceCome, untilStill, ViewRestMs } from './tableView.js'

const Frame = 16

describe('Contract, Pick conventions: when the map has come to rest', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        vi.stubGlobal('requestAnimationFrame', (frame: (at: number) => void) =>
            setTimeout(() => frame(performance.now()), Frame)
        )
        vi.stubGlobal('cancelAnimationFrame', (frame: number) => clearTimeout(frame))
        vi.stubGlobal('document', { hidden: false })
    })
    afterEach(() => {
        vi.unstubAllGlobals()
        vi.useRealTimers()
    })

    const Told = ViewRestMs + 2 * Frame

    it('a slide that never starts ends by itself, once', () => {
        const rested = vi.fn()
        untilStill(rested)
        vi.advanceTimersByTime(Told - 1)
        expect(rested).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1000)
        expect(rested).toHaveBeenCalledTimes(1)
    })

    it('one on its way isn’t over, nor is one whose next frame is late', () => {
        const rested = vi.fn()
        const still = untilStill(rested)
        for (let frame = 0; frame < 20; frame += 1) {
            still.moved()
            vi.advanceTimersByTime(Frame)
        }
        still.moved()
        vi.advanceTimersByTime(ViewRestMs + Frame + 1)
        still.moved()
        vi.advanceTimersByTime(Told - 1)
        expect(rested).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(rested).toHaveBeenCalledTimes(1)
    })

    it('one asked for anew leaves the last untold', () => {
        const rested = vi.fn()
        untilStill(rested).stop()
        vi.advanceTimersByTime(1000)
        expect(rested).not.toHaveBeenCalled()
    })
    it('a view on its way is waited for on each frame, however long its slide takes', () => {
        const told = vi.fn()
        let comes = true
        onceCome(() => comes, 1000, told)
        vi.advanceTimersByTime(20 * Frame)
        expect(told).not.toHaveBeenCalled()
        comes = false
        vi.advanceTimersByTime(Frame)
        expect(told).toHaveBeenCalledTimes(1)
        vi.advanceTimersByTime(2000)
        expect(told).toHaveBeenCalledTimes(1)
    })

    it('one on a page out of sight, which draws no frame, is not waited for', () => {
        const told = vi.fn()
        vi.stubGlobal('document', { hidden: true })
        onceCome(() => true, 1000, told)
        expect(told).toHaveBeenCalledTimes(1)
        vi.advanceTimersByTime(2000)
        expect(told).toHaveBeenCalledTimes(1)
    })

    it('one that never comes, or whose page draws no frame, is waited for no longer than asked', () => {
        const told = vi.fn()
        onceCome(() => true, 1000, told)
        vi.advanceTimersByTime(999)
        expect(told).not.toHaveBeenCalled()
        vi.advanceTimersByTime(2000)
        expect(told).toHaveBeenCalledTimes(1)
    })
})
