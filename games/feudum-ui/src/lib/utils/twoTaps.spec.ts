import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Point } from '@tabletop/common'
import { onTwoTaps } from './twoTaps.js'

/** Node has no touch events of its own. */
class Fingers extends Event {
    readonly touches: readonly { readonly clientX: number; readonly clientY: number }[]
    override readonly timeStamp: number

    constructor(type: string, at: readonly Point[], timeStamp: number) {
        super(type, { cancelable: true })
        this.touches = at.map(({ x, y }) => ({ clientX: x, clientY: y }))
        this.timeStamp = timeStamp
    }
}

let deafen: (() => void) | undefined

afterEach(() => deafen?.())

const Spot = { x: 268, y: 225 }

function map({ held = true, press = false } = {}) {
    const viewport = new EventTarget()
    const done = vi.fn()
    deafen = onTwoTaps(viewport, { held: () => held, isPress: () => press, done })
    const tap = (
        from: number,
        {
            at = Spot,
            to = at,
            length = 60,
            second
        }: {
            at?: Point
            to?: Point
            length?: number
            second?: Point
        } = {}
    ) => {
        viewport.dispatchEvent(new Fingers('touchstart', [at], from))
        if (second) {
            viewport.dispatchEvent(new Fingers('touchstart', [at, second], from + 10))
        }
        viewport.dispatchEvent(new Fingers('touchmove', [to], from + 20))
        const up = new Fingers('touchend', [], from + length)
        viewport.dispatchEvent(up)
        return up.defaultPrevented
    }
    return { tap, done }
}

describe('Contract, Full screen: two taps on a map held still', () => {
    it('two quick taps are told once, and the second is spent on it', () => {
        const { tap, done } = map()
        expect(tap(0)).toBe(false)
        expect(done).not.toHaveBeenCalled()
        expect(tap(200, { at: { x: Spot.x + 12, y: Spot.y } })).toBe(true)
        expect(done).toHaveBeenCalledTimes(1)
        tap(400)
        expect(done, 'a third begins anew').toHaveBeenCalledTimes(1)
    })

    it.each([
        { what: 'far apart in time', second: { from: 500 } },
        { what: 'far apart on the map', second: { from: 200, at: { x: Spot.x + 60, y: Spot.y } } },
        { what: 'the second held long', second: { from: 200, length: 500 } },
        { what: 'the second a drag', second: { from: 200, to: { x: Spot.x + 40, y: Spot.y } } },
        { what: 'the second with two fingers', second: { from: 200, second: { x: 100, y: 100 } } }
    ])('two taps $what are not told', ({ second: { from, ...how } }) => {
        const { tap, done } = map()
        tap(0)
        tap(from, how)
        expect(done).not.toHaveBeenCalled()
    })

    it.each([
        { what: 'a map that is free, whose taps the wrapper counts', held: false },
        { what: 'a piece', press: true }
    ])('two taps on $what are not told', (on) => {
        const { tap, done } = map(on)
        tap(0)
        tap(200)
        expect(done).not.toHaveBeenCalled()
    })
})
