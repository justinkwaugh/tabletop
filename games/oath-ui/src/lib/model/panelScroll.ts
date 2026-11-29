import type { Attachment } from 'svelte/attachments'

/** The shadow a pinned answer row casts over what scrolls under it (`FitBox`), in px. */
const PIN_SHADOW = 8

/** The nearest ancestor that scrolls up and down and has more than it shows. */
function scrollerOf(node: HTMLElement): HTMLElement | undefined {
    for (let at = node.parentElement; at; at = at.parentElement) {
        const { overflowY } = getComputedStyle(at)
        const scrolls = overflowY === 'auto' || overflowY === 'scroll'
        if (scrolls && at.scrollHeight > at.clientHeight) return at
    }
    return undefined
}

/**
 * Brings an element into view inside the panel that scrolls around it, by the least scroll and
 * above an answer row pinned to the panel's bottom; its top first when the room is too short for
 * all of it. Only that panel moves, never the page, and a panel that shows it already stays put.
 */
export function revealInPanel(node: HTMLElement): void {
    const scroller = scrollerOf(node)
    if (!scroller) return
    const view = scroller.getBoundingClientRect()
    // A panel drawn smaller than its size scrolls in its own pixels.
    const scale = scroller.offsetHeight > 0 ? view.height / scroller.offsetHeight : 1
    // What the panel shows, inside its border; a pinned row (on one line, in a panel that scrolls)
    // covers its bottom by its height and its shadow, whether or not it has reached that place yet.
    const top = view.top + scroller.clientTop * scale
    const shown = top + scroller.clientHeight * scale
    const pin = [...scroller.querySelectorAll<HTMLElement>('[data-answer-row][data-pinned]')].find(
        (row) => !row.contains(node)
    )
    const bottom = pin ? shown - pin.getBoundingClientRect().height - PIN_SHADOW * scale : shown
    const box = node.getBoundingClientRect()
    const shift =
        box.top < top
            ? box.top - top
            : box.bottom > bottom
              ? Math.min(box.bottom - bottom, box.top - top)
              : 0
    if (shift !== 0) scroller.scrollTop += shift / scale
}

/** `revealInPanel` once the element is drawn, after the panel has measured and pinned the change. */
export const revealWhenShown: Attachment<HTMLElement> = (node) => {
    let inner = 0
    const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => revealInPanel(node))
    })
    return () => {
        cancelAnimationFrame(outer)
        cancelAnimationFrame(inner)
    }
}
