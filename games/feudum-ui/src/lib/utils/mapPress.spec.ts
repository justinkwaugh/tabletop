import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Point } from '@tabletop/common'
import { spendMapPress } from './mapPress.js'

/** Node has no pointer events of its own. */
class Pointer extends Event {
    readonly clientX: number
    readonly clientY: number

    constructor(
        type: string,
        { x, y }: Point,
        readonly detail = 0
    ) {
        super(type, { cancelable: true })
        this.clientX = x
        this.clientY = y
    }
}

let deafen: (() => void) | undefined

afterEach(() => deafen?.())

function board(takes = true) {
    const viewport = new EventTarget()
    const end = vi.fn()
    deafen = spendMapPress(viewport, { takes: () => takes, spend: end })
    return {
        end,
        press(
            from: Point,
            {
                over = [],
                to = from,
                clicks = to
            }: { over?: Point[]; to?: Point; clicks?: Point } = {}
        ) {
            viewport.dispatchEvent(new Pointer('pointerdown', from))
            for (const at of over) {
                viewport.dispatchEvent(new Pointer('pointermove', at))
            }
            viewport.dispatchEvent(new Pointer('pointerup', to))
            const click = new Pointer('click', clicks, 1)
            viewport.dispatchEvent(click)
            return click.defaultPrevented
        }
    }
}

const Spot = { x: 268, y: 225 }

describe('Contract, Animation plan: a press on the map ends a dawn’s steps', () => {
    it('a press ends them, and is spent on it', () => {
        const { press, end } = board()
        expect(press(Spot)).toBe(true)
        expect(end).toHaveBeenCalledTimes(1)
    })

    it('a tap whose click the browser gives a piece beside it is a press, not a drag', () => {
        const { press, end } = board()
        expect(press(Spot, { clicks: { x: Spot.x + 7, y: Spot.y } })).toBe(true)
        expect(end).toHaveBeenCalledTimes(1)
    })

    it('a drag is the view’s, and the next press is a press again', () => {
        const { press, end } = board()
        expect(press(Spot, { to: { x: Spot.x + 40, y: Spot.y } })).toBe(false)
        expect(end).not.toHaveBeenCalled()
        press(Spot)
        expect(end).toHaveBeenCalledTimes(1)
    })

    it('a drag that ends where it began is a drag still, and a mouse moved after a press no drag', () => {
        const { press, end } = board()
        const away = { x: Spot.x, y: Spot.y - 60 }
        expect(press(Spot, { over: [away, Spot] })).toBe(false)
        expect(end).not.toHaveBeenCalled()
        press(Spot)
        expect(end).toHaveBeenCalledTimes(1)
    })

    it('with no step playing the board has its press', () => {
        const { press, end } = board(false)
        expect(press(Spot)).toBe(false)
        expect(end).not.toHaveBeenCalled()
    })
})
