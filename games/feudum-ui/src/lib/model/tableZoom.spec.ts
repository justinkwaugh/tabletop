import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TableArea } from '$lib/utils/boardGeometry.js'
import { untilStill, ViewRestMs } from '$lib/utils/tableView.js'
import { TableZoom } from './tableZoom.svelte.js'

const View = { width: 800, height: 400 }
const LaidOut = { width: 2000, height: 1000 }

function table({ scale = 0.4, x = 0, y = 0 } = {}) {
    const drawn = scale - 0.001
    const view = {
        viewScale: () => scale,
        focusRect: vi.fn(),
        revealRect: vi.fn(),
        fitToContent: vi.fn()
    }
    const moved = vi.fn()
    const zoom = new TableZoom({
        view: () => view,
        viewSize: () => View,
        laidOut: () => LaidOut,
        // The drawn box is rounded: a little narrower than the table's size, the view's a fraction
        // off.
        shown: () => ({
            x: TableArea.x + (x * scale) / drawn,
            y: TableArea.y + (y * scale) / drawn,
            width: (View.width + 0.4) / drawn,
            height: (View.height - 0.4) / drawn,
            scale: drawn
        }),
        moved,
        onceRests: vi.fn()
    })
    return { zoom, view, moved }
}

describe('Contract, Full screen: a press on the plus or the minus', () => {
    it('draws the table a step larger or smaller, round what stands in the middle of the view', () => {
        const { zoom, view } = table({ scale: 0.55, x: 100, y: 50 })
        const middle = { x: 100 + 400 / 0.55, y: 50 + 200 / 0.55, width: 0, height: 0 }

        zoom.step('in')
        const [larger, by] = view.focusRect.mock.lastCall ?? []
        expect(larger.x).toBeCloseTo(middle.x)
        expect(larger.y).toBeCloseTo(middle.y)
        expect(larger).toMatchObject({ width: 0, height: 0 })
        expect(by.maxScale).toBeCloseTo(0.7)
        expect(by).toMatchObject({ padding: { x: 0, y: 0 }, animate: true })

        zoom.step('out')
        expect(view.focusRect.mock.lastCall?.[1].maxScale).toBeCloseTo(0.4)
    })

    it('takes the table’s own edge where the view’s middle is past it', () => {
        const { zoom, view } = table({ scale: 0.55, x: -900, y: 900 })
        zoom.step('in')
        expect(view.focusRect.mock.lastCall?.[0]).toMatchObject({ x: 0, y: 1000 })
    })

    it('is told of as a hand’s move, before the table goes', () => {
        const { zoom, view, moved } = table()
        zoom.step('in')
        expect(moved).toHaveBeenCalledOnce()
        expect(moved.mock.invocationCallOrder[0]).toBeLessThan(
            view.focusRect.mock.invocationCallOrder[0]
        )
    })

    it('does nothing with no step left its way', () => {
        const { zoom, view, moved } = table()
        expect(zoom.next('out')).toBeUndefined()
        zoom.step('out')
        expect(view.focusRect).not.toHaveBeenCalled()
        expect(moved).not.toHaveBeenCalled()
        expect(zoom.steps).toBe(false)
    })

    it('is let go once the table rests, which moves nothing: a new size keeps what the view shows', () => {
        const { zoom, view } = table()
        zoom.step('in')
        expect(zoom.steps).toBe(true)
        zoom.letGo()
        expect(view.revealRect).toHaveBeenCalledExactlyOnceWith({
            x: 1000,
            y: 500,
            width: 0,
            height: 0
        })
        expect(zoom.steps).toBe(false)
    })

    it('a frame, a fit or a hand that comes first keeps its own place', () => {
        const rect = { x: 1, y: 2, width: 3, height: 4 }
        const asked = { maxScale: 1, padding: { x: 0, y: 0 }, animate: false }
        const next: ((zoom: TableZoom) => void)[] = [
            (zoom) => zoom.focusRect(rect, asked),
            (zoom) => zoom.fitToContent({ animate: false }),
            (zoom) => zoom.handMoved()
        ]
        for (const comes of next) {
            const { zoom, view } = table()
            zoom.step('in')
            comes(zoom)
            expect(zoom.steps).toBe(false)
            zoom.letGo()
            expect(view.revealRect).not.toHaveBeenCalled()
        }
    })
})

describe('Contract, Full screen: presses on the plus one after the other', () => {
    const Frame = 16
    const SlideMs = 180
    const [Least, Step] = [0.4, 0.15]

    beforeEach(() => {
        vi.useFakeTimers()
        vi.stubGlobal('requestAnimationFrame', (frame: () => void) => setTimeout(frame, Frame))
        vi.stubGlobal('cancelAnimationFrame', (frame: number) => clearTimeout(frame))
    })
    afterEach(() => {
        vi.unstubAllGlobals()
        vi.useRealTimers()
    })

    /** It slides to what it is asked for, as the wrapper's does, until another place cuts it. */
    function slidingTable() {
        let scale = Least
        let frame: ReturnType<typeof setTimeout> | undefined
        let still: ReturnType<typeof untilStill> | undefined
        const stands = () => clearTimeout(frame)
        const slide = (to: number) => {
            stands()
            const from = scale
            const began = performance.now()
            const next = () => {
                const gone = Math.min(1, (performance.now() - began) / SlideMs)
                scale = from + (to - from) * gone
                still?.moved()
                frame = gone < 1 ? setTimeout(next, Frame) : undefined
            }
            frame = setTimeout(next, Frame)
        }
        const zoom = new TableZoom({
            view: () => ({
                viewScale: () => scale,
                focusRect: (_, asked) => slide(asked?.maxScale ?? scale),
                revealRect: stands,
                fitToContent: stands
            }),
            viewSize: () => View,
            laidOut: () => LaidOut,
            shown: () => ({ ...TableArea, scale }),
            moved: () => {},
            onceRests: (told) => {
                still?.stop()
                still = told && untilStill(told)
            }
        })
        return { zoom, press: () => zoom.step('in'), scaleNow: () => scale }
    }

    it('each takes its step, whenever it comes as the last one rests', () => {
        for (
            let apart = SlideMs + 2 * Frame;
            apart <= SlideMs + ViewRestMs + 6 * Frame;
            apart += 1
        ) {
            const { zoom, press, scaleNow } = slidingTable()
            for (let presses = 1; presses <= 3; presses += 1) {
                press()
                vi.advanceTimersByTime(apart)
                expect(scaleNow(), `press ${presses}, ${apart} ms apart`).toBeCloseTo(
                    Least + presses * Step
                )
            }
            vi.advanceTimersByTime(1000)
            expect(zoom.steps).toBe(false)
        }
    })
})
