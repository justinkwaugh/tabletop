import type { Point } from '@tabletop/common'

/** The scaling wrapper takes a press that slides this far, in px, as a drag. */
const PressSlack = 5

/**
 * How far it slid is read from the pointer: a phone may give the click of a tap the place of a
 * piece beside it.
 */
export function spendMapPress(
    viewport: Pick<HTMLElement, 'addEventListener'>,
    press: {
        readonly takes: (pressed: EventTarget | null) => boolean
        readonly spend: () => void
    }
): () => void {
    const listening = new AbortController()
    const options = { capture: true, signal: listening.signal }
    let down: Point | undefined
    let dragged = false
    viewport.addEventListener(
        'pointerdown',
        ({ clientX: x, clientY: y }) => {
            down = { x, y }
            dragged = false
        },
        options
    )
    /** One that comes back to where it began is a drag as well. */
    const slides = ({ clientX, clientY }: PointerEvent) => {
        if (down) {
            dragged ||= Math.hypot(clientX - down.x, clientY - down.y) >= PressSlack
        }
    }
    viewport.addEventListener('pointermove', slides, options)
    viewport.addEventListener(
        'pointerup',
        (event) => {
            slides(event)
            down = undefined
        },
        options
    )
    viewport.addEventListener(
        'click',
        (event) => {
            const drags = dragged && event.detail > 0
            if (drags || !press.takes(event.target)) {
                return
            }
            event.preventDefault()
            event.stopImmediatePropagation()
            press.spend()
        },
        options
    )
    return () => listening.abort()
}
