import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HexId } from '@tabletop/ride-the-rails'
import {
    LONG_PRESS_MS,
    LONG_PRESS_SLOP_PX,
    LongPress,
    TAP_TO_CLICK_MS,
    type Contact
} from './longPress.js'

const DENVER: HexId = 'hex.usa.8-22'

function contact(overrides: Partial<Contact> = {}): Contact {
    return {
        pointerId: 1,
        pointerType: 'touch',
        isPrimary: true,
        clientX: 100,
        clientY: 200,
        timeStamp: 0,
        ...overrides
    }
}

describe('a long press on a city', () => {
    let held: HexId[]
    let released: number
    let press: LongPress

    beforeEach(() => {
        vi.useFakeTimers()
        held = []
        released = 0
        press = new LongPress({
            onHold: (hexId) => held.push(hexId),
            onRelease: () => (released += 1)
        })
    })

    afterEach(() => {
        press.cancel()
        vi.useRealTimers()
    })

    it('shows the tag once the finger has rested long enough, and hides it on the lift', () => {
        press.down(contact(), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS - 1)
        expect(held).toEqual([])
        vi.advanceTimersByTime(1)
        expect(held).toEqual([DENVER])
        press.up(contact({ timeStamp: 600 }))
        expect(released).toBe(1)
    })

    it('swallows the click the browser sends after it, and only that one', () => {
        press.down(contact(), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        press.up(contact({ timeStamp: 600 }))
        expect(press.swallowsClick({ timeStamp: 610 })).toBe(true)
        expect(press.swallowsClick({ timeStamp: 620 })).toBe(false)
    })

    it('lets a click through once the lift is long past, or a new touch has begun', () => {
        press.down(contact(), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        press.up(contact({ timeStamp: 600 }))
        expect(press.swallowsClick({ timeStamp: 600 + TAP_TO_CLICK_MS + 1 })).toBe(false)

        press.down(contact({ timeStamp: 2000 }), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        press.up(contact({ timeStamp: 2600 }))
        // A browser that sends no click after a long press: the next tap still presses.
        press.down(contact({ timeStamp: 2700 }), DENVER)
        press.up(contact({ timeStamp: 2750 }))
        expect(press.swallowsClick({ timeStamp: 2760 })).toBe(false)
    })

    it('is a tap, not a long press, when the finger lifts early: its click presses', () => {
        press.down(contact(), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS / 2)
        press.up(contact({ timeStamp: LONG_PRESS_MS / 2 }))
        vi.advanceTimersByTime(LONG_PRESS_MS)
        expect(held).toEqual([])
        expect(released).toBe(0)
        expect(press.swallowsClick({ timeStamp: LONG_PRESS_MS / 2 + 10 })).toBe(false)
    })

    it('never shows for a drag: a finger that moves past the slop pans', () => {
        press.down(contact(), DENVER)
        press.move(contact({ clientX: 100 + LONG_PRESS_SLOP_PX - 1 }))
        vi.advanceTimersByTime(LONG_PRESS_MS / 2)
        press.move(contact({ clientX: 100 + LONG_PRESS_SLOP_PX + 1 }))
        vi.advanceTimersByTime(LONG_PRESS_MS)
        expect(held).toEqual([])
        press.up(contact({ timeStamp: 900 }))
        expect(press.swallowsClick({ timeStamp: 910 })).toBe(false)
    })

    it('hides a shown tag when the finger then drags', () => {
        press.down(contact(), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        press.move(contact({ clientY: 200 + LONG_PRESS_SLOP_PX + 1 }))
        expect(released).toBe(1)
        press.up(contact({ timeStamp: 900 }))
        expect(released).toBe(1)
        expect(press.swallowsClick({ timeStamp: 910 })).toBe(true)
    })

    it('swallows the click after a shown tag drifts away, as the lift was a long press', () => {
        // A browser's own tap slop is wider than the hold's, so a lift after a small drift still
        // sends a click, and the long press never presses the hex.
        press.down(contact(), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        press.move(contact({ clientX: 100 + LONG_PRESS_SLOP_PX + 1 }))
        press.up(contact({ timeStamp: 900 }))
        expect(press.swallowsClick({ timeStamp: 910 })).toBe(true)
        expect(press.swallowsClick({ timeStamp: 920 })).toBe(false)
    })

    it('never shows for a pinch: a second finger cancels it, whichever lands first', () => {
        press.down(contact(), DENVER)
        press.down(contact({ pointerId: 2, isPrimary: false, clientX: 160 }), undefined)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        expect(held).toEqual([])
        press.up(contact())
        press.up(contact({ pointerId: 2 }))

        press.down(contact({ pointerId: 3 }), undefined)
        press.down(contact({ pointerId: 4, isPrimary: false }), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        expect(held).toEqual([])
    })

    it('starts nowhere but a city, and never for a mouse', () => {
        press.down(contact(), undefined)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        press.up(contact())
        press.down(contact({ pointerType: 'mouse' }), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        expect(held).toEqual([])
    })

    it('hides a shown tag when the browser takes the pointer back, and owes no click for it', () => {
        press.down(contact(), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        press.drop(contact({ timeStamp: 600 }))
        expect(released).toBe(1)
        expect(press.swallowsClick({ timeStamp: 610 })).toBe(false)
        // The finger is gone: the next touch is one finger, not a pinch.
        press.down(contact({ pointerId: 2 }), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        expect(held).toEqual([DENVER, DENVER])
    })

    it('still shows after a lift the document never heard: a primary touch is the only finger', () => {
        // The finger lifts over a hex the board has just removed, so its pointerup never comes.
        press.down(contact(), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        expect(held).toEqual([DENVER])
        // The browser marks the next touch primary: no other finger is down, so this is no pinch.
        press.down(contact({ pointerId: 2, timeStamp: 3000 }), DENVER)
        expect(released).toBe(1)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        expect(held).toEqual([DENVER, DENVER])
    })

    it('lets a mouse click through after a long press whose click never came', () => {
        press.down(contact(), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        press.up(contact({ timeStamp: 600 }))
        press.down(contact({ pointerId: 9, pointerType: 'mouse', timeStamp: 700 }), DENVER)
        expect(press.swallowsClick({ timeStamp: 710 })).toBe(false)
    })

    it('hides a shown tag when the gesture is cancelled, as the board going away does', () => {
        press.down(contact(), DENVER)
        vi.advanceTimersByTime(LONG_PRESS_MS)
        press.cancel()
        expect(released).toBe(1)
        press.cancel()
        expect(released).toBe(1)
    })
})
