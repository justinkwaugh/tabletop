import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import { visualClientRect } from '@tabletop/frontend-components'
import { TEMPO } from '../animators/tempo.js'

// A part of the table, in its units, which are CSS pixels before the view scales them.
export type FitBox = { x: number; y: number; width: number; height: number }

// How the board comes to a new fit: at once; easing over a moment on its own, as when a choice
// marks spaces further out; or on a move's timeline, which the board's animator plays.
export type FitMotion = 'snap' | 'settle' | 'timeline'

// Where the board's units show on screen: a point (x, y) of the table shows at
// (cx + u x, cy + u y).
type Mapping = { u: number; cx: number; cy: number }

const SETTLE_EASE = 'power2.inOut'

// Fits the board's svg to a box. The box is written once, at the start; the board then eases
// from where it showed to where the box shows it by a transform on the svg alone, which the
// browser moves as one layer, rather than writing the viewBox every frame and drawing the whole
// board again each time. The view round the board refits to the svg's new size as it likes;
// each frame measures where that leaves the svg, so the board eases true wherever it goes.
export class BoardFit {
    private svg: SVGSVGElement | undefined
    // What the board is fitted to, the size it takes in the view.
    private box: FitBox | undefined
    // What the svg draws, its viewBox: at least that much. An iPhone may cut off what is drawn past
    // an svg's own edge (docs/phone-rendering.md), so it reaches out by negative margins instead.
    private drawn: FitBox | undefined
    private from: Mapping | undefined
    private progress = { t: 1 }
    // The transform written, as fractions of the svg's own size and a scale, to see past it
    // when measuring where the svg lies.
    private shift = { a: 0, b: 0, s: 1 }
    private local: gsap.core.Tween | undefined
    // A change waiting for a move's timeline to play it.
    private waiting = false
    // The state a move is about to show, whose fit the move plays.
    private expected: object | undefined

    // `settled` is told each time the board comes to rest at a new fit.
    constructor(private readonly settled: () => void = () => {}) {}

    readonly attach: Attachment<SVGSVGElement> = (svg) => {
        this.svg = svg
        svg.style.transformOrigin = '0 0'
        if (this.box && this.drawn) writeBox(svg, this.box, this.drawn)
        // The view refits round the svg as its size changes, before the frame is drawn: the
        // board is moved again to show where it should.
        const observer = new ResizeObserver(() => {
            if (this.from) this.write()
        })
        observer.observe(svg)
        return () => {
            observer.disconnect()
            this.finish()
            if (this.svg === svg) this.svg = undefined
        }
    }

    // The next state shown is a move's, whose timeline will play the fit it brings.
    expect(state: object) {
        this.expected = state
    }

    expects(state: object): boolean {
        return this.expected === state
    }

    // Fits the board to `box`, drawing all of `drawn`, as `motion` says.
    show(box: FitBox, drawn: FitBox, motion: FitMotion) {
        const svg = this.svg
        const was = this.drawn
        if (was && this.box && sameBox(this.box, box) && sameBox(was, drawn)) return
        this.box = box
        this.drawn = drawn
        if (!svg) return
        const from = was && motion !== 'snap' ? this.mapping(was) : undefined
        this.local?.kill()
        this.local = undefined
        writeBox(svg, box, drawn)
        if (!from) {
            this.clear()
            return
        }
        this.from = from
        this.progress = { t: 0 }
        svg.style.willChange = 'transform'
        this.write()
        if (motion === 'settle') {
            this.local = gsap.to(this.progress, {
                t: 1,
                duration: SETTLE_TIME,
                ease: SETTLE_EASE,
                onUpdate: () => this.write(),
                onComplete: () => this.finish()
            })
        } else {
            this.waiting = true
        }
    }

    // Plays the fit a move brought on its timeline, from `at` over `time`.
    play(timeline: gsap.core.Timeline, at: number, time: number) {
        this.expected = undefined
        if (!this.waiting) return
        this.waiting = false
        const progress = this.progress
        timeline.to(
            progress,
            {
                t: 1,
                duration: time,
                ease: SETTLE_EASE,
                onUpdate: () => this.write(),
                onComplete: () => this.finish()
            },
            at
        )
    }

    // Ends any easing at once, the board shown at its fit.
    finish() {
        const easing = this.from !== undefined
        this.local?.kill()
        this.local = undefined
        this.waiting = false
        this.expected = undefined
        this.clear()
        if (easing) this.settled()
    }

    private clear() {
        this.from = undefined
        this.progress = { t: 1 }
        this.shift = { a: 0, b: 0, s: 1 }
        if (this.svg) {
            this.svg.style.transform = ''
            this.svg.style.willChange = ''
        }
    }

    // Where the board shows now, `box` drawn as the svg lies, transform and all.
    private mapping(box: FitBox): Mapping | undefined {
        const svg = this.svg
        if (!svg) return undefined
        const rect = visualClientRect(svg)
        if (rect.width <= 0 || box.width <= 0) return undefined
        const u = rect.width / box.width
        return { u, cx: rect.left - u * box.x, cy: rect.top - u * box.y }
    }

    // Moves the svg so the board shows `t` of the way from where it showed to its new fit.
    private write() {
        const svg = this.svg
        const box = this.drawn
        const from = this.from
        if (!svg || !box || !from) return
        const t = this.progress.t
        // Where the svg lies without the transform written.
        const shown = visualClientRect(svg)
        const { a, b, s } = this.shift
        const width = shown.width / s
        const height = shown.height / s
        if (width <= 0 || height <= 0 || box.width <= 0) return
        const left = shown.left - a * width
        const top = shown.top - b * height
        const u1 = width / box.width
        const to = { u: u1, cx: left - u1 * box.x, cy: top - u1 * box.y }
        const mix = (p: number, q: number) => p + (q - p) * t
        const u = mix(from.u, to.u)
        const cx = mix(from.cx, to.cx)
        const cy = mix(from.cy, to.cy)
        const next = {
            a: (cx + u * box.x - left) / width,
            b: (cy + u * box.y - top) / height,
            s: u / u1
        }
        this.shift = next
        svg.style.transform =
            t >= 1
                ? ''
                : `translate(${(next.a * 100).toFixed(4)}%, ${(next.b * 100).toFixed(4)}%) ` +
                  `scale(${next.s.toFixed(5)})`
    }
}

// How long the board eases to a fit a choice brings, the spaces it marks further out.
export const SETTLE_TIME = 0.32 * TEMPO

function writeBox(svg: SVGSVGElement, box: FitBox, drawn: FitBox) {
    svg.setAttribute('viewBox', `${drawn.x} ${drawn.y} ${drawn.width} ${drawn.height}`)
    svg.setAttribute('width', String(drawn.width))
    svg.setAttribute('height', String(drawn.height))
    const left = drawn.x - box.x
    const top = drawn.y - box.y
    svg.style.margin =
        `${top}px ${box.width - drawn.width - left}px ` +
        `${box.height - drawn.height - top}px ${left}px`
}

function sameBox(a: FitBox, b: FitBox): boolean {
    return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}
