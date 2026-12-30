export type PopoverPlace = {
    left: number
    top?: number
    bottom?: number
    maxHeight: number
}

const GAP = 6
const MARGIN = 8

// Below the anchor, or above it where there is more room, starting at its left edge and kept on
// the screen. Top-layer popovers are placed by hand.
export function popoverNearAnchor(anchor: HTMLElement, width: number): PopoverPlace {
    const bounds = anchor.getBoundingClientRect()
    const view = window.visualViewport
    const viewTop = view?.offsetTop ?? 0
    const viewBottom = view ? view.offsetTop + view.height : window.innerHeight
    const left = Math.max(MARGIN, Math.min(bounds.left, window.innerWidth - width - MARGIN))
    const below = viewBottom - bounds.bottom - GAP - MARGIN
    const above = bounds.top - viewTop - GAP - MARGIN
    if (below >= above) return { left, top: bounds.bottom + GAP, maxHeight: below }
    return { left, bottom: window.innerHeight - bounds.top + GAP, maxHeight: above }
}
