import { titleRootOf } from './titleRoot.js'

/** In px. */
const SlidePx = 10

interface HeldPress {
    readonly button: HTMLElement
    readonly x: number
    readonly y: number
    readonly top: number
}

/**
 * A browser names a click's target from where the finger comes up, which by then may be another
 * good, or the board.
 */
export class SteadyPress {
    private held: HeldPress | undefined

    readonly attach = (card: HTMLElement) => {
        const listening = new AbortController()
        const options = { capture: true, signal: listening.signal }
        card.addEventListener('pointerdown', (event) => this.down(event), options)
        titleRootOf(card).addEventListener('click', (event) => this.click(event), options)
        return () => listening.abort()
    }

    private down({ target, clientX: x, clientY: y }: PointerEvent) {
        const button = this.buttonAt(target)
        this.held = button && { button, x, y, top: button.getBoundingClientRect().top }
    }

    private click(event: Event) {
        const { held } = this
        this.held = undefined
        if (
            !(event instanceof MouseEvent) ||
            !held?.button.isConnected ||
            held.button.getBoundingClientRect().top === held.top ||
            Math.hypot(event.clientX - held.x, event.clientY - held.y) > SlidePx ||
            this.buttonAt(event.target) === held.button
        ) {
            return
        }
        event.preventDefault()
        event.stopImmediatePropagation()
        held.button.click()
    }

    private buttonAt(target: EventTarget | null): HTMLElement | undefined {
        return target instanceof Element ? (target.closest('button') ?? undefined) : undefined
    }
}
