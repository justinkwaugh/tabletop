import type { Attachment } from 'svelte/attachments'
import type { Point } from '@tabletop/common'
import { visualClientRect } from '@tabletop/frontend-components'

const HOLD_MS = 380
const HOLD_SLIP = 10

export type CloseLookAt = { cardId: number; card: DOMRect; panel: DOMRect; touched: boolean }

// Which of a panel's cards the viewer is reading closely (CardCloseUp.svelte): the one under a mouse,
// or, by touch, one tapped where a tap does nothing else, or any held. The panel's cards are marked
// `data-card`; `chooses` says which of them a tap chooses instead. One set of handlers sits on the
// panel, since listeners for touches that come and go restyle an iPhone's whole page
// (docs/phone-rendering.md).
export class CloseLook {
    shown: CloseLookAt | undefined = $state.raw()
    private timer: ReturnType<typeof setTimeout> | undefined
    private pressedAt: Point | undefined
    private held = false
    // By what pressed last: WebKit says the click after a touch is a mouse's.
    private touching = false

    constructor(private readonly chooses: (cardId: number) => boolean) {}

    readonly panel: Attachment<HTMLElement> = () => () => this.close()

    close = () => {
        this.letGo()
        this.shown = undefined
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

    private look(event: Event, panel: HTMLElement, touched: boolean) {
        const at = this.cardAt(event)
        this.shown = at && {
            cardId: at.cardId,
            card: visualClientRect(at.element),
            panel: visualClientRect(panel),
            touched
        }
    }

    readonly handlers = {
        onpointerover: (event: PointerEvent & { currentTarget: HTMLElement }) => {
            if (event.pointerType === 'mouse') this.look(event, event.currentTarget, false)
        },
        onpointerout: (event: PointerEvent & { currentTarget: HTMLElement }) => {
            const to = event.relatedTarget
            const inside = to instanceof Node && event.currentTarget.contains(to)
            if (event.pointerType === 'mouse' && !inside) this.close()
        },
        onpointerdown: (event: PointerEvent & { currentTarget: HTMLElement }) => {
            this.letGo()
            this.held = false
            this.touching = event.pointerType !== 'mouse'
            if (!this.touching) return
            const panel = event.currentTarget
            this.pressedAt = { x: event.clientX, y: event.clientY }
            this.timer = setTimeout(() => {
                this.held = true
                this.look(event, panel, true)
            }, HOLD_MS)
        },
        onpointermove: (event: PointerEvent) => {
            const from = this.pressedAt
            if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > HOLD_SLIP) {
                this.letGo()
            }
        },
        onpointerup: () => this.letGo(),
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
            if (!this.touching) return
            const cardId = this.cardAt(event)?.cardId
            const again = cardId === this.shown?.cardId
            if (cardId === undefined || again || this.chooses(cardId)) this.close()
            else this.look(event, event.currentTarget, true)
        }
    }
}
