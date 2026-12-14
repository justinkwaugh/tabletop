export type PopoverBelowEnd = { right: number; top: number }

// A popover lies in the top layer, clear of the header its button sits in, so it is placed by
// hand: below the button, its end on the button's, and never past the screen's other edge.
export function popoverBelowEnd(anchor: HTMLElement, width = 0, margin = 8): PopoverBelowEnd {
    const bounds = anchor.getBoundingClientRect()
    return {
        right: Math.max(
            margin,
            Math.min(window.innerWidth - bounds.right, window.innerWidth - width - margin)
        ),
        top: bounds.bottom + 6
    }
}
