import type { HexId } from '@tabletop/ride-the-rails'

// Contract, Look: city name tag. On a touch screen a finger held still on a city shows its name
// tag until it lifts. A drag pans and a second finger pinches, so neither shows it, and the click
// a browser may send after the lift is not a press.

/** How long a finger rests on a city before its tag shows. */
export const LONG_PRESS_MS = 450
/** How far a finger may wander and still be held still; farther, it is panning the board. */
export const LONG_PRESS_SLOP_PX = 8
/** The longest a browser takes from lifting a finger to the click it sends for it. */
export const TAP_TO_CLICK_MS = 1000

/**
 * What a long press reads of a pointer event. `isPrimary` marks a touch that lands with no other
 * finger down, which is how a lift the document never heard (its target removed under the finger)
 * stops counting as a finger still down.
 */
export type Contact = Pick<
    PointerEvent,
    'pointerId' | 'pointerType' | 'isPrimary' | 'clientX' | 'clientY' | 'timeStamp'
>

export type LongPressHandlers = {
    /** The finger has rested long enough on the city in this hex. */
    onHold: (hexId: HexId) => void
    /** The finger that showed the tag has lifted, moved on, or been joined by another. */
    onRelease: () => void
}

type Hold = {
    pointerId: number
    x: number
    y: number
    timer: ReturnType<typeof setTimeout>
    shown: boolean
}

/**
 * One board's long press. The board passes it every touch or pen pointer's down, move, up and
 * cancel, with the city hex a down landed on (none off a city), and asks it about each click.
 */
export class LongPress {
    private readonly fingers = new Set<number>()
    private hold: Hold | undefined
    /** Until when a click is the one the browser sends for a long press's lift. */
    private swallowUntil: number | undefined
    /**
     * The finger whose hold showed a tag, until it lifts. A drift past the slop hides the tag but
     * keeps this, as a browser's own tap slop is wider and still sends a click for the lift.
     */
    private shownPointerId: number | undefined

    constructor(private readonly handlers: LongPressHandlers) {}

    down(event: Contact, cityHexId: HexId | undefined) {
        // A new press begins: a click still owed to the last long press never came.
        this.swallowUntil = undefined
        if (event.pointerType === 'mouse') return
        if (event.isPrimary) {
            // No other finger is down: one still counted lifted where the document never heard.
            this.fingers.clear()
            this.shownPointerId = undefined
            this.cancel()
        }
        this.fingers.add(event.pointerId)
        if (this.fingers.size > 1) {
            this.cancel()
            return
        }
        if (!cityHexId) return
        const hold: Hold = {
            pointerId: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            timer: setTimeout(() => {
                hold.shown = true
                this.shownPointerId = hold.pointerId
                this.handlers.onHold(cityHexId)
            }, LONG_PRESS_MS),
            shown: false
        }
        this.hold = hold
    }

    move(event: Contact) {
        const hold = this.hold
        if (!hold || event.pointerId !== hold.pointerId) return
        const moved = Math.hypot(event.clientX - hold.x, event.clientY - hold.y)
        if (moved > LONG_PRESS_SLOP_PX) this.cancel()
    }

    up(event: Contact) {
        this.fingers.delete(event.pointerId)
        if (event.pointerId === this.shownPointerId) {
            this.shownPointerId = undefined
            this.swallowUntil = event.timeStamp + TAP_TO_CLICK_MS
        }
        if (this.hold?.pointerId === event.pointerId) this.cancel()
    }

    /** A pointer the browser took back (its gesture cancelled): no click follows it. */
    drop(event: Contact) {
        this.fingers.delete(event.pointerId)
        if (event.pointerId === this.shownPointerId) this.shownPointerId = undefined
        if (this.hold?.pointerId === event.pointerId) this.cancel()
    }

    /** Ends a hold under way, hiding its tag if it showed. */
    cancel() {
        const hold = this.hold
        if (!hold) return
        this.hold = undefined
        clearTimeout(hold.timer)
        if (hold.shown) this.handlers.onRelease()
    }

    /** Whether this click is the one sent for a long press's lift, which never presses. */
    swallowsClick(event: Pick<Event, 'timeStamp'>): boolean {
        const until = this.swallowUntil
        this.swallowUntil = undefined
        return until !== undefined && event.timeStamp <= until
    }
}
