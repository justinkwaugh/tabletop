import type { Attachment } from 'svelte/attachments'
import type { Point } from '@tabletop/common'
import { visualClientRect } from '@tabletop/frontend-components'

const HOLD_MS = 380
const HOLD_SLIP = 10
// How long after a press held is let go its own click may still come.
const CLICK_MS = 400

export type CloseLookAt = { cardId: number; card: DOMRect; panel: DOMRect }

// Which of a panel's cards the viewer is reading closely (CardCloseUp.svelte): one pressed where a
// press does nothing else, or any held, by mouse and touch alike. The panel's cards are marked
// `data-card`; `chooses` says which of them a press chooses instead. One set of handlers sits on the
// panel, since listeners for touches that come and go restyle an iPhone's whole page
// (docs/phone-rendering.md).
export class CloseLook {
    // Gone with its card, should that leave the panel as it is read.
    readonly shown: CloseLookAt | undefined = $derived.by(() =>
        this.looked && this.holds(this.looked.cardId) ? this.looked : undefined
    )
    private looked: CloseLookAt | undefined = $state.raw()
    private timer: ReturnType<typeof setTimeout> | undefined
    private pressedAt: Point | undefined
    private held = false

    // `alone`: the press that puts the card away does nothing else, where the cards and what lies
    // round them would otherwise take it as a move. `holds`: whether a card is still the panel's.
    constructor(
        private readonly chooses: (cardId: number) => boolean,
        private readonly alone = false,
        private readonly holds: (cardId: number) => boolean = () => true
    ) {}

    readonly panel: Attachment<HTMLElement> = (panel) => {
        // A press outside the panel puts the card away; one on the card itself it hears.
        const elsewhere = (event: MouseEvent) => {
            const { target } = event
            if (!this.shown) {
                this.looked = undefined
                return
            }
            if (!(target instanceof Element)) return
            if (this.alone) {
                if (target.closest('.close-look')) return
                event.preventDefault()
                event.stopPropagation()
                if (this.held) this.held = false
                else this.close()
                return
            }
            if (!panel.contains(target) && !target.closest('.close-look')) this.close()
        }
        window.addEventListener('click', elsewhere, true)
        return () => {
            window.removeEventListener('click', elsewhere, true)
            this.close()
        }
    }

    close = () => {
        this.letGo()
        this.looked = undefined
    }

    private letGo() {
        clearTimeout(this.timer)
        this.pressedAt = undefined
    }

    private cardAt(event: Event): { element: HTMLElement; cardId: number } | undefined {
        const { target } = event
        const element =
            target instanceof Element ? target.closest<HTMLElement>('[data-card]') : null
        return element ? { element, cardId: Number(element.dataset.card) } : undefined
    }

    private look(event: Event, panel: HTMLElement) {
        const at = this.cardAt(event)
        this.looked = at && {
            cardId: at.cardId,
            card: visualClientRect(at.element),
            panel: visualClientRect(panel)
        }
    }

    readonly handlers = {
        onpointerdown: (event: PointerEvent & { currentTarget: HTMLElement }) => {
            this.letGo()
            this.held = false
            if (event.button !== 0) return
            const panel = event.currentTarget
            this.pressedAt = { x: event.clientX, y: event.clientY }
            this.timer = setTimeout(() => {
                this.held = true
                this.look(event, panel)
            }, HOLD_MS)
        },
        onpointermove: (event: PointerEvent) => {
            const from = this.pressedAt
            if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > HOLD_SLIP) {
                this.letGo()
            }
        },
        onpointerup: () => {
            this.letGo()
            if (this.held) setTimeout(() => (this.held = false), CLICK_MS)
        },
        onscroll: this.close,
        // Android's own menu for a press held.
        oncontextmenu: (event: Event) => event.preventDefault(),
        // Before the card hears it, so letting go of one held does not choose it.
        onclickcapture: (event: MouseEvent & { currentTarget: HTMLElement }) => {
            if (this.held) {
                this.held = false
                event.preventDefault()
                event.stopPropagation()
                return
            }
            const cardId = this.cardAt(event)?.cardId
            const again = cardId === this.shown?.cardId
            if (cardId === undefined || again || this.chooses(cardId)) this.close()
            else this.look(event, event.currentTarget)
        }
    }
}
