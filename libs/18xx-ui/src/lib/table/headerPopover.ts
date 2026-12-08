import { closeOnOutsidePressOrEscape } from '@tabletop/frontend-components'
import { popoverBelowEnd } from '../presentation/popoverPlacement.js'
import { holdFocus } from '../stock/startDismissal.js'

export const ActionListPopoverWidth = 320

/**
 * Manual-popover lifecycle for header popovers opened by long press: releasing the hold on the
 * anchor must leave the panel open, while clicking the anchor again is left to its trigger unless
 * the anchor has become disabled.
 */
export function openHeaderPopover(
    element: HTMLDivElement,
    anchor: HTMLElement | undefined,
    width: number,
    onclose: () => void
): () => void {
    if (anchor) {
        const bounds = popoverBelowEnd(anchor, width)
        element.style.right = `${bounds.right}px`
        element.style.top = `${bounds.top}px`
    }
    element.showPopover()
    const returnFocus = holdFocus(element)
    const stopListening = closeOnOutsidePressOrEscape(element, anchor, onclose)
    return () => {
        stopListening()
        if (element.matches(':popover-open')) element.hidePopover()
        returnFocus()
    }
}
