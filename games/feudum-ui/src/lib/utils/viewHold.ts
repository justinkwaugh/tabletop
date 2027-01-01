/** What a hand pans and zooms the board's view with, read by the scaling wrapper round it. */
const HandMoves = ['wheel', 'mousedown', 'touchstart', 'touchmove', 'gesturestart'] as const

const isPan = (event: Event) =>
    event.type === 'mousedown' ||
    (typeof TouchEvent !== 'undefined' && event instanceof TouchEvent && event.touches.length === 1)

/**
 * A hand's pan, wheel and pinch end here, before the scaling wrapper reads them. One lasting set of
 * listeners, idle unless `held`: WebKit restyles the page whenever a wheel or touch listener comes
 * or goes.
 */
export function holdView(
    viewport: HTMLElement,
    held: { readonly pan: () => boolean; readonly zoom: () => boolean }
): () => void {
    const view = viewport.closest('[data-board-view]')
    const listening = new AbortController()
    const { signal } = listening
    const stop = (event: Event) => {
        if (!(isPan(event) ? held.pan() : held.zoom())) {
            return
        }
        event.stopPropagation()
        // What scrolls over the view scrolls itself.
        if (event.target instanceof Element && event.target.closest('[data-view-scrolls]')) {
            return
        }
        if (event.type === 'wheel') {
            // Unread by the wrapper, a wheel would scroll the page behind, or zoom it.
            event.preventDefault()
        }
    }
    const stopInMargin = (event: Event) => {
        const { target } = event
        if (target instanceof Element && target !== viewport && target.contains(viewport)) {
            stop(event)
        }
    }
    for (const kind of HandMoves) {
        viewport.addEventListener(kind, stop, { passive: false, signal })
        view?.addEventListener(kind, stopInMargin, { capture: true, passive: false, signal })
    }
    return () => listening.abort()
}
