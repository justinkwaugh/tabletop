import type { Attachment } from 'svelte/attachments'
import type { Point } from '@tabletop/common'
import { visualClientRect } from '@tabletop/frontend-components'

// How long a finger rests before it looks past a piece, in milliseconds, and how far it may
// stray meanwhile, in screen pixels.
const HOLD = { delay: 350, slop: 8 }

// Where the viewer looks past the pieces, in board units: under a mouse or pen, or under a finger
// held still where `covers` finds a piece, until it lifts. The tap such a hold ends in, and the
// menu a long press may open, choose nothing; held anywhere else, a press is an ordinary tap.
export class SeeThrough {
    at: Point | undefined = $state()
    private press: { x: number; y: number; timer: ReturnType<typeof setTimeout> } | undefined
    private held = false

    constructor(private readonly covers: (at: Point) => boolean) {}

    attach: Attachment<SVGSVGElement> = (svg) => {
        const listeners = new AbortController()
        const on = <Name extends keyof SVGSVGElementEventMap>(
            name: Name,
            listener: (event: SVGSVGElementEventMap[Name]) => void
        ) => svg.addEventListener(name, listener, { capture: true, signal: listeners.signal })

        on('pointerdown', (event) => {
            // A second finger is a pinch.
            this.letGo()
            if (event.pointerType !== 'touch' || !event.isPrimary) return
            const { clientX: x, clientY: y } = event
            const timer = setTimeout(() => {
                const at = boardPoint(svg, x, y)
                if (at === undefined || !this.covers(at)) return
                this.held = true
                this.at = at
            }, HOLD.delay)
            this.press = { x, y, timer }
        })
        on('pointermove', (event) => {
            const { press } = this
            if (event.pointerType !== 'touch' || this.held) {
                this.at = boardPoint(svg, event.clientX, event.clientY)
            } else if (
                press !== undefined &&
                Math.hypot(event.clientX - press.x, event.clientY - press.y) > HOLD.slop
            ) {
                this.letGo()
            }
        })
        on('pointerup', (event) => {
            if (event.pointerType !== 'touch') return
            // Still held for the click that follows.
            const { held } = this
            this.letGo()
            this.held = held
        })
        on('pointercancel', () => this.letGo())
        on('click', (event) => {
            this.swallow(event)
            // What a click puts down under the mouse shows whole until the mouse moves.
            this.letGo()
        })
        on('contextmenu', (event) => this.swallow(event))
        // Not captured, which would hear the pointer leave each square.
        svg.addEventListener(
            'pointerleave',
            (event) => {
                if (event.pointerType !== 'touch') this.letGo()
            },
            { signal: listeners.signal }
        )
        return () => {
            listeners.abort()
            this.letGo()
        }
    }

    private swallow(event: Event) {
        if (!this.held) return
        event.preventDefault()
        event.stopPropagation()
    }

    private letGo() {
        clearTimeout(this.press?.timer)
        this.press = undefined
        this.held = false
        this.at = undefined
    }
}

function boardPoint(svg: SVGSVGElement, clientX: number, clientY: number): Point | undefined {
    const shown = visualClientRect(svg)
    const frame = svg.viewBox.baseVal
    if (shown.width === 0 || shown.height === 0) return undefined
    return {
        x: frame.x + ((clientX - shown.left) / shown.width) * frame.width,
        y: frame.y + ((clientY - shown.top) / shown.height) * frame.height
    }
}
