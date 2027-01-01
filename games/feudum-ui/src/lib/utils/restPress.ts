/** In px. */
const SlidePx = 10

export interface RestedTable {
    readonly resting: () => boolean
    readonly endRest: () => void
    readonly shown: () => boolean
    readonly settled: () => Promise<void>
}

interface HeldPress {
    readonly pointerId: number
    readonly x: number
    readonly y: number
}

function clickOn(target: Element, { clientX, clientY }: { clientX: number; clientY: number }) {
    target.dispatchEvent(
        new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            composed: true,
            clientX,
            clientY,
            detail: 1
        })
    )
}

/**
 * A browser names a click's target from where the button went down, which the new state may have
 * redrawn, so such a click is given to the piece now there.
 */
export class RestPress {
    private held: HeldPress | undefined

    constructor(private readonly table: RestedTable) {}

    readonly attach = (node: HTMLElement) => {
        const listening = new AbortController()
        const { signal } = listening
        const options = { capture: true, signal }
        node.addEventListener('pointerdown', (event) => this.down(event), options)
        node.addEventListener('pointerup', (event) => this.up(node, event), options)
        node.addEventListener('click', (event) => this.click(node, event), options)
        node.addEventListener('keydown', (event) => this.key(event), options)
        return () => listening.abort()
    }

    private down(event: PointerEvent) {
        this.held = undefined
        if (this.table.resting()) {
            const { pointerId, clientX: x, clientY: y } = event
            this.held = { pointerId, x, y }
            this.table.endRest()
        }
    }

    private up(node: HTMLElement, event: PointerEvent) {
        const { held } = this
        if (!held || held.pointerId !== event.pointerId) {
            return
        }
        if (Math.hypot(event.clientX - held.x, event.clientY - held.y) > SlidePx) {
            this.held = undefined
            return
        }
        // A mouse's click comes in the same task as its release, or not at all where the piece it
        // went down on is gone. A finger's comes later, aimed at what is drawn by then.
        if (event.pointerType === 'mouse' && event.button === 0) {
            setTimeout(() => {
                if (this.held === held) {
                    this.held = undefined
                    this.land(node, event)
                }
            })
        }
    }

    private click(node: HTMLElement, event: MouseEvent) {
        const { held } = this
        this.held = undefined
        if (held) {
            const under = this.under(node, event)
            if (under && under !== event.target) {
                event.preventDefault()
                event.stopImmediatePropagation()
                clickOn(under, event)
            }
            return
        }
        // A click with no press before it, as a screen reader makes one.
        const { target } = event
        if (this.table.resting() && target instanceof Element) {
            event.preventDefault()
            event.stopImmediatePropagation()
            this.table.endRest()
            void this.table.settled().then(() => {
                if (target.isConnected) {
                    clickOn(target, event)
                }
            })
        }
    }

    private key({ key }: KeyboardEvent) {
        if ((key === 'Enter' || key === ' ') && this.table.resting()) {
            this.table.endRest()
        }
    }

    private land(node: HTMLElement, at: PointerEvent) {
        const under = this.under(node, at)
        if (under) {
            clickOn(under, at)
        }
    }

    private under(node: HTMLElement, { clientX, clientY }: MouseEvent): Element | undefined {
        const root = node.getRootNode()
        if (!this.table.shown() || !(root instanceof Document || root instanceof ShadowRoot)) {
            return undefined
        }
        const under = root.elementFromPoint(clientX, clientY)
        return under && node.contains(under) ? under : undefined
    }
}
