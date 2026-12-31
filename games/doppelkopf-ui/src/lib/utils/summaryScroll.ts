/**
 * Lets the hand summary on the table scroll under a wheel or a finger, which the table around it
 * would otherwise take to zoom or pan. Pinches still zoom the table, and a finger on a summary with
 * nothing to scroll still pans it.
 *
 * Attached to the table rather than the summary, so the listeners stay for the table's life: adding
 * or removing one restyles the whole page on phones.
 */
export function keepSummaryScroll(table: HTMLElement) {
    // Set while one finger that began on the summary is scrolling it.
    let scrolling = false

    function onWheel(event: WheelEvent) {
        if (summaryOf(event) && !event.ctrlKey) {
            event.stopPropagation()
        }
    }

    function onTouchStart(event: TouchEvent) {
        // A second finger makes it a pinch, which is the table's.
        scrolling = event.touches.length === 1 && canScroll(event)
        keep(event)
    }

    function onTouchEnd(event: TouchEvent) {
        keep(event)
        scrolling = false
    }

    function keep(event: TouchEvent) {
        if (scrolling) {
            event.stopPropagation()
        }
    }

    const passive = { passive: true }
    table.addEventListener('wheel', onWheel, passive)
    table.addEventListener('touchstart', onTouchStart, passive)
    table.addEventListener('touchmove', keep, passive)
    table.addEventListener('touchend', onTouchEnd, passive)
    table.addEventListener('touchcancel', onTouchEnd, passive)
    return () => {
        table.removeEventListener('wheel', onWheel)
        table.removeEventListener('touchstart', onTouchStart)
        table.removeEventListener('touchmove', keep)
        table.removeEventListener('touchend', onTouchEnd)
        table.removeEventListener('touchcancel', onTouchEnd)
    }
}

function summaryOf(event: Event) {
    return event.target instanceof Element ? event.target.closest('.hand-summary') : null
}

// Whether the summary or its score sheet, whichever the finger is on, has more to show.
function canScroll(event: Event) {
    const summary = summaryOf(event)
    let element = event.target instanceof Element ? event.target : null
    while (summary && element && element !== summary) {
        if (
            element.scrollHeight > element.clientHeight &&
            /auto|scroll/.test(getComputedStyle(element).overflowY)
        ) {
            return true
        }
        element = element.parentElement
    }
    return false
}
