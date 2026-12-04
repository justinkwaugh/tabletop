import type { CompanyCardStarts } from '../session/companyCardStarts.js'

/**
 * Closes a company's start on Escape or a press outside it. The press that chooses the company's
 * home on the map leaves it open, and any other closes it only after its own click has run, so Undo
 * or a stock menu acts on the start first rather than finding it already dropped.
 */
export function dismissStart(
    element: HTMLElement,
    starts: Pick<CompanyCardStarts, 'awaitingHome'>,
    inside: (node: Node) => boolean,
    withinMap: (node: Node) => boolean,
    onclose: () => void
) {
    const outside = (target: EventTarget | null) => target instanceof Node && !inside(target)
    const choosesHome = (target: EventTarget | null) =>
        starts.awaitingHome && target instanceof Node && withinMap(target)
    let dismissing = false
    const notePress = (event: PointerEvent) => {
        dismissing = outside(event.target) && !choosesHome(event.target)
    }
    const dismiss = (event: MouseEvent) => {
        if (dismissing && outside(event.target)) onclose()
        dismissing = false
    }
    const escape = (event: KeyboardEvent) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        const layers = [...document.querySelectorAll(':modal, :popover-open')]
        if (layers.every((layer) => layer === element)) onclose()
    }
    document.addEventListener('pointerdown', notePress, true)
    document.addEventListener('click', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
        document.removeEventListener('pointerdown', notePress, true)
        document.removeEventListener('click', dismiss)
        document.removeEventListener('keydown', escape)
    }
}

/** Moves focus into an element while it is open, and back to where it was as it closes. */
export function holdFocus(element: HTMLElement) {
    const returnTo = document.activeElement
    element.focus({ preventScroll: true })
    return () => {
        const focus = document.activeElement
        if (
            returnTo instanceof HTMLElement &&
            (!focus || focus === document.body || element.contains(focus))
        )
            returnTo.focus({ preventScroll: true })
    }
}
