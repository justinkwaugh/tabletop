import { untrack } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import type { Space } from '$lib/board/view.js'
import type { MexicaGameSession } from './session.svelte.js'

// The turn's band holds the tools too from this width on; narrower, they lie along the board's foot.
const WIDE = 860
// Water left clear round the board, in screen pixels.
const CLEAR = { left: 4, top: 8, right: 4, bottom: 6 }

// The space the board is shown in and how much of it the turn's band, the side column and the
// dock of tools lie over: the lake runs on under them, and the board sits in what is left clear.
export class BoardSpace {
    space: Space | undefined = $state.raw()
    wide = $state(false)

    private view: Element | undefined
    private dockNode: Element | undefined
    // The page's band, and the one full screen draws in its dialog, which counts while it is there.
    private readonly bands: Element[] = []
    private frame = 0
    private readonly observer = new ResizeObserver(() => this.measure())

    constructor(private readonly session: MexicaGameSession) {}

    readonly surface: Attachment<HTMLElement> = (node) => {
        this.view = node
        return this.watch(node, () => (this.view = undefined))
    }

    readonly band: Attachment<HTMLElement> = (node) => {
        this.bands.push(node)
        return this.watch(node, () => this.bands.splice(this.bands.indexOf(node), 1))
    }

    readonly dock: Attachment<HTMLElement> = (node) => {
        this.dockNode = node
        return this.watch(node, () => (this.dockNode = undefined))
    }

    private watch(node: Element, forget: () => void) {
        this.observer.observe(node)
        // Before the first frame, so the table opens as it will stay.
        untrack(() => this.measure())
        return () => {
            this.observer.unobserve(node)
            forget()
            this.measure()
        }
    }

    private measure() {
        const band = this.bands.at(-1)?.getBoundingClientRect()
        const view = this.view?.getBoundingClientRect()
        if (band === undefined || view === undefined || band.width === 0 || view.width === 0) return
        this.widen(band.width >= WIDE)
        const over = band.bottom > view.top + 1
        const dock = this.dockNode?.getBoundingClientRect()
        const space: Space = {
            width: view.width,
            height: view.height,
            left: CLEAR.left + (over ? band.left - view.left : 0),
            top: CLEAR.top + (over ? band.bottom - view.top : 0),
            right: CLEAR.right + (over ? view.right - band.right : 0),
            bottom: CLEAR.bottom + (dock ? view.bottom - dock.top : 0)
        }
        if (this.space !== undefined && sameSpace(this.space, space)) return
        this.session.boardSpaceChanged(space)
        this.space = space
    }

    // Moving the tools changes the height of the band being observed, so once the table is up that
    // waits for the next frame, outside the observer's own.
    private widen(wide: boolean) {
        cancelAnimationFrame(this.frame)
        if (this.space === undefined) this.wide = wide
        else if (wide !== this.wide) this.frame = requestAnimationFrame(() => (this.wide = wide))
    }
}

function sameSpace(a: Space, b: Space): boolean {
    return (['width', 'height', 'left', 'top', 'right', 'bottom'] as const).every(
        (side) => Math.abs(a[side] - b[side]) < 0.5
    )
}
