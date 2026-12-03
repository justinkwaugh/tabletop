const CardControls = 'button, a, input, select, [data-card-controls]'

/** A click on a card's own controls is theirs, not the card's shortcut. */
export function pressesCardItself(event: MouseEvent): boolean {
    return !(event.target instanceof Element && event.target.closest(CardControls))
}

export function controlMiddleY(control: Element): number {
    const bounds = control.getBoundingClientRect()
    return bounds.y + bounds.height / 2
}

/** Brings a card's controls into view as they open at its bottom. */
export function showWhole(controls: HTMLElement) {
    controls.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
