import type { Point } from '@tabletop/common'

/**
 * As the scaling wrapper counts them: a tap's most length and slide, and two taps' most gap and way
 * apart.
 */
const TapMs = 300
const TapSlide = 10
const GapMs = 300
const Apart = 30

const Presses =
    'a[href], button, input, select, textarea, ' +
    ['button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'option', 'menuitem']
        .map((role) => `[role="${role}"]`)
        .join(', ')

/** As the scaling wrapper judges it. */
export function isPressed(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) {
        return false
    }
    const control = target.closest(Presses)
    const works = control !== null && !control.matches(':disabled, [aria-disabled="true"]')
    return works || getComputedStyle(target).cursor === 'pointer'
}

interface TwoTaps {
    readonly held: () => boolean
    readonly isPress: (target: EventTarget | null) => boolean
    readonly done: () => void
}

/**
 * The scaling wrapper isn't told of them, lest one stop the map's slide. One lasting set of
 * listeners, as `holdView`'s.
 */
export function onTwoTaps(
    viewport: Pick<HTMLElement, 'addEventListener'>,
    { held, isPress, done }: TwoTaps
): () => void {
    const listening = new AbortController()
    const { signal } = listening
    let down: { readonly at: Point; readonly since: number } | undefined
    let last: { readonly at: Point; readonly since: number } | undefined
    const farFrom = (at: Point, { clientX, clientY }: Touch) =>
        Math.hypot(clientX - at.x, clientY - at.y)
    const startOver = () => {
        down = undefined
        last = undefined
    }
    viewport.addEventListener(
        'touchstart',
        ({ touches, target, timeStamp }) => {
            const [finger] = touches
            if (touches.length !== 1 || !held() || isPress(target)) {
                startOver()
                return
            }
            if (last && (timeStamp - last.since > GapMs || farFrom(last.at, finger) > Apart)) {
                last = undefined
            }
            down = { at: { x: finger.clientX, y: finger.clientY }, since: timeStamp }
        },
        { passive: true, signal }
    )
    viewport.addEventListener(
        'touchmove',
        ({ touches }) => {
            if (down && farFrom(down.at, touches[0]) > TapSlide) {
                startOver()
            }
        },
        { passive: true, signal }
    )
    viewport.addEventListener(
        'touchend',
        (event) => {
            const tap = down
            down = undefined
            if (!tap || event.timeStamp - tap.since > TapMs) {
                last = undefined
            } else if (last) {
                last = undefined
                event.preventDefault()
                done()
            } else {
                last = { at: tap.at, since: event.timeStamp }
            }
        },
        { passive: false, signal }
    )
    viewport.addEventListener('touchcancel', startOver, { signal })
    return () => listening.abort()
}
