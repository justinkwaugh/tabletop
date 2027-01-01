import { titleRootOf } from './titleRoot.js'

export function focusedIn(node: Element): Element | undefined {
    const { activeElement } = node.ownerDocument
    return activeElement && titleRootOf(node).contains(activeElement) ? activeElement : undefined
}

/** A browser gives the focus to the page as what held it leaves or is disabled. */
export function isFocusLost({ ownerDocument }: Element): boolean {
    return ownerDocument.activeElement === ownerDocument.body
}

export function handFocusOn(
    held: Element | undefined,
    next: () => HTMLElement | SVGElement | null | undefined
): void {
    if (held && !held.isConnected && isFocusLost(held)) {
        next()?.focus({ preventScroll: true })
    }
}
