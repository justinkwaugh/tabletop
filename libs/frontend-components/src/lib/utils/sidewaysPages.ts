import { fingerVelocity } from './touchFling.js'

/** A swipe this far toward the next page, as a share of the way there, turns to it. */
const TURN_SHARE = 0.2
/** A swipe lifted this fast toward the next page, in px/ms, turns to it however short it was. */
const TURN_VELOCITY = 0.3
/** iOS sends no touchmove while a finger rests, so a finger lifted after a pause has no speed. */
const STILL_BEFORE_LIFT_MS = 100
const GLIDE_MS = 250

export type SnapAlign = 'start' | 'center' | 'end'

/** Where `scroller` rests to show `column` aligned as a CSS `scroll-snap-align` would put it. */
export function snapPosition(scroller: HTMLElement, column: Element, align: SnapAlign) {
    const range = scroller.scrollWidth - scroller.clientWidth
    const rect = column.getBoundingClientRect()
    const left = rect.left - scroller.getBoundingClientRect().left + scroller.scrollLeft
    const slack = rect.width - scroller.clientWidth
    const position = align === 'start' ? left : align === 'end' ? left + slack : left + slack / 2
    return Math.round(Math.min(Math.max(position, 0), range))
}

function inlineSnapAlign(column: Element): SnapAlign | undefined {
    const align = getComputedStyle(column).scrollSnapAlign.split(' ').at(-1)
    return align === 'start' || align === 'center' || align === 'end' ? align : undefined
}

/** The scroller's pages: where it rests on each column of its row that has a snap alignment. */
function pagePositions(scroller: HTMLElement) {
    const positions = new Set<number>()
    for (const column of scroller.querySelectorAll(':scope > * > *')) {
        const align = inlineSnapAlign(column)
        if (align) positions.add(snapPosition(scroller, column, align))
    }
    return [...positions].sort((a, b) => a - b)
}

function nearestIndex(positions: number[], position: number) {
    let nearest = 0
    for (let index = 1; index < positions.length; index++)
        if (Math.abs(positions[index] - position) < Math.abs(positions[nearest] - position))
            nearest = index
    return nearest
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

type Swipe = {
    before: number
    after: number
    page: number
    velocity: number
    lastMoveAt: number
}

type Glide = { frame: number; target: number }

/**
 * Pages a row of columns, each column's `scroll-snap-align` marking its page. CSS
 * `scroll-snap-stop` pages native swipes. A swipe a script carries on from the board or an inner
 * scroller would be snapped back at each step, so snapping is off for it; it turns one page at most
 * and glides there as the finger lifts.
 */
class SidewaysPager {
    #swipe: Swipe | undefined
    #glide: Glide | undefined

    constructor(readonly scroller: HTMLElement) {}

    /** Scrolls like `scrollLeft -= fingerDelta`, and returns how far it moved. */
    scrollWithFinger(fingerDelta: number) {
        const start = this.scroller.scrollLeft
        // A lifted swipe's fling would fight its glide, so it stops here.
        if (this.#glide) return 0
        this.#swipe ??= this.#beginSwipe(start)
        const swipe = this.#swipe
        if (!swipe) {
            this.scroller.scrollLeft -= fingerDelta
            return start - this.scroller.scrollLeft
        }
        this.scroller.scrollLeft = Math.min(
            Math.max(start - fingerDelta, swipe.before),
            swipe.after
        )
        const now = performance.now()
        swipe.velocity = fingerVelocity(
            swipe.velocity,
            -fingerDelta,
            Math.max(1, now - swipe.lastMoveAt)
        )
        swipe.lastMoveAt = now
        return start - this.scroller.scrollLeft
    }

    #beginSwipe(start: number): Swipe | undefined {
        if (getComputedStyle(this.scroller).scrollSnapType === 'none') return undefined
        const positions = pagePositions(this.scroller)
        if (positions.length < 2) return undefined
        const index = nearestIndex(positions, start)
        this.scroller.style.scrollSnapType = 'none'
        liveSwipes.add(this)
        return {
            page: positions[index],
            before: positions[index - 1] ?? positions[index],
            after: positions[index + 1] ?? positions[index],
            velocity: 0,
            lastMoveAt: performance.now()
        }
    }

    /** Glides to the page the lifted swipe turned to, read afresh in case the row has changed. */
    lift() {
        const swipe = this.#swipe
        if (!swipe) return
        this.#swipe = undefined
        liveSwipes.delete(this)
        const positions = pagePositions(this.scroller)
        if (positions.length < 2) return this.#restoreSnapping()
        const position = this.scroller.scrollLeft
        const moved = position - swipe.page
        const velocity =
            performance.now() - swipe.lastMoveAt > STILL_BEFORE_LIFT_MS ? 0 : swipe.velocity
        const direction = Math.sign(moved || velocity)
        const index = nearestIndex(positions, swipe.page)
        const next = positions[index + direction] ?? positions[index]
        const share = next === positions[index] ? 0 : moved / (next - positions[index])
        const turns = share >= TURN_SHARE || velocity * direction >= TURN_VELOCITY
        this.#glideTo(turns ? next : positions[index])
    }

    /** A touch on a gliding scroller lands it on its page at once, ready for the new swipe. */
    land() {
        const glide = this.#glide
        if (!glide) return
        cancelAnimationFrame(glide.frame)
        this.scroller.scrollLeft = glide.target
        this.#restoreSnapping()
    }

    #glideTo(target: number) {
        const from = this.scroller.scrollLeft
        let startedAt: number | undefined
        const step = (now: number) => {
            startedAt ??= now
            const progress = Math.min(1, (now - startedAt) / GLIDE_MS)
            this.scroller.scrollLeft = from + (target - from) * easeOut(progress)
            if (progress < 1) {
                if (this.#glide) this.#glide.frame = requestAnimationFrame(step)
                return
            }
            this.#restoreSnapping()
        }
        this.#glide = { frame: requestAnimationFrame(step), target }
        glidingPagers.add(this)
    }

    #restoreSnapping() {
        this.#glide = undefined
        glidingPagers.delete(this)
        this.scroller.style.scrollSnapType = ''
    }

    destroy() {
        if (this.#glide) cancelAnimationFrame(this.#glide.frame)
        this.#swipe = undefined
        liveSwipes.delete(this)
        this.#restoreSnapping()
    }
}

const pagers = new WeakMap<HTMLElement, SidewaysPager>()
const liveSwipes = new Set<SidewaysPager>()
const glidingPagers = new Set<SidewaysPager>()

function onTouchStart(event: TouchEvent) {
    // A swipe still live as a lone finger lands lost its lift, as when a touchend never arrives.
    if (event.touches.length === 1) for (const pager of [...liveSwipes]) pager.lift()
    const target = event.target
    for (const pager of [...glidingPagers])
        if (target instanceof Node && pager.scroller.contains(target)) pager.land()
}

function onTouchEnd(event: TouchEvent) {
    if (event.touches.length > 0) return
    for (const pager of [...liveSwipes]) pager.lift()
}

// Added once, as the page loads: WebKit restyles the whole page whenever a touch listener is added or
// removed.
if (typeof window !== 'undefined') {
    window.addEventListener('touchstart', onTouchStart, { capture: true, passive: true })
    window.addEventListener('touchend', onTouchEnd, { capture: true, passive: true })
    window.addEventListener('touchcancel', onTouchEnd, { capture: true, passive: true })
}

export function sidewaysPagesOf(element: HTMLElement) {
    return pagers.get(element)
}

/** Pages the scroller's row of columns; see `SidewaysPager`. */
export function pageSideways(scroller: HTMLElement) {
    const pager = new SidewaysPager(scroller)
    pagers.set(scroller, pager)
    return () => {
        pager.destroy()
        pagers.delete(scroller)
    }
}
