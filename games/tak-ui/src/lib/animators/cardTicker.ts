import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type { AnimationContext, TransitionStep } from '@tabletop/frontend-components'
import type { HydratedTakGameState, PieceColor } from '@tabletop/tak'
import type { TakGameSession } from '$lib/model/session.svelte.js'
import { ANIMATED_KINDS } from './animatedKinds.js'

// Pieces only ever leave a reserve. As a placed piece starts to fall onto the board, one leaves
// the card it came from: the stone count rolls down to the next number, as a counter does, or the
// capstone itself rises out of its place and fades, leaving its dashed outline. A side's flats
// change as the move lands, their digits rolling up or down, green for a gain or red for a loss
// and fading back to ink. A step without an action (Undo, a step back) just shows the counts it
// leads to, and a page load, a sync with the server or a switch of view shows the counts at once, as
// the board shows its pieces.

// Seconds and pixels: shorter than a placement's fall and bounces, so the move never waits on it.
const LEAVE = { rise: 16, duration: 0.32, fadeFrom: 0.35 }
const ROLL = { duration: 0.224, ease: 'power2.inOut' }
const FIGURE_SPACE = '\u2007'
const FLASH = { hold: 0.25, fade: 0.5, gain: '#2f7d32', loss: '#c0392b' }

// The counts on a card.
export type Tally = 'stones' | 'flats'
const TALLIES: readonly Tally[] = ['stones', 'flats']

type Step = TransitionStep<HydratedTakGameState, AnimationContext>
// A capstone's place on a card: the piece, and the outline it leaves.
type Slot = { piece: Element; outline: Element }

export class CardTicker {
    private readonly counts = new Map<string, HTMLElement>()
    private readonly nexts = new Map<string, HTMLElement>()
    private readonly slots = new Map<string, Slot>()
    private readonly listener = (step: Step) => this.present(step)
    private timeline: gsap.core.Timeline | undefined
    // The flats, played once the move has landed on a timeline of their own, so the next move
    // need not wait for them.
    private landing: gsap.core.Timeline | undefined
    // The state whose counts the flats roll toward.
    private landingTo: HydratedTakGameState | undefined
    // Whether a step has moved anything since the cards were last put right. Clearing GSAP's
    // properties reads each node's computed style, a style pass every state change could do
    // without.
    private moved = false

    constructor(private readonly session: TakGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.land(this.session.gameState)
        }
    }

    // The node a side's count is written in; its text is written directly as it changes.
    count(color: PieceColor, tally: Tally): Attachment<HTMLElement> {
        return this.keep(this.counts, `${tally} ${color}`)
    }

    // The digits a count rolls to, drawn over it while it rolls.
    next(color: PieceColor, tally: Tally): Attachment<HTMLElement> {
        return this.keep(this.nexts, `${tally} ${color}`)
    }

    // A capstone's place on a card, holding its piece and its outline.
    capstone(color: PieceColor, index: number): Attachment<HTMLElement> {
        const key = `${color} ${index}`
        return (node) => {
            const piece = node.querySelector('[data-part="piece"]')
            const outline = node.querySelector('[data-part="outline"]')
            if (piece === null || outline === null) return
            this.slots.set(key, { piece, outline })
            return () => {
                if (this.slots.get(key)?.piece === piece) this.slots.delete(key)
            }
        }
    }

    private keep<K, N extends Element>(nodes: Map<K, N>, key: K): Attachment<N> {
        return (node) => {
            nodes.set(key, node)
            return () => {
                if (nodes.get(key) === node) nodes.delete(key)
            }
        }
    }

    // Every state the table shows, a silent one too (a swap in History, which plays no step): a
    // flats roll playing toward its counts plays on, and otherwise each card shows its counts.
    shows(state: HydratedTakGameState) {
        if (this.landing !== undefined && this.landingTo && sameCounts(this.landingTo, state))
            return
        this.land(state)
    }

    // Each step of a transition starts from its own state, so a replay of several actions rolls
    // each count on from the last, never back to the counts the transition started from.
    private async present({ kind, from, to, action, animationContext }: Step) {
        if (from === undefined) return
        this.land(from)
        if (action === undefined || !ANIMATED_KINDS.has(kind)) return
        const timeline = gsap.timeline()
        const landing = gsap.timeline({ paused: true })
        for (const { playerId } of to.players) {
            const color = to.colorOf(playerId)
            const was = from.board.reserve(color)
            const now = to.board.reserve(color)
            if (now.stones < was.stones) this.roll(timeline, `stones ${color}`, now.stones, -1)
            for (let index = now.capstones; index < was.capstones; index++) {
                this.capstoneLeaves(timeline, `${color} ${index}`)
            }
            this.flats(landing, color, from.board.flatCount(color), to.board.flatCount(color))
        }
        if (timeline.getChildren().length > 0) {
            this.timeline = timeline
            this.moved = true
            animationContext.actionTimeline.add(timeline, 0)
        }
        if (landing.getChildren().length > 0) {
            this.landing = landing
            this.landingTo = to
            this.moved = true
            // Drawn at once, as the state the move leads to is shown, so the new count never shows
            // before it rolls in.
            const start = () => void landing.seek(0.001, false).play()
            animationContext.finalTimeline.call(start, undefined, 0)
        }
    }

    private flats(timeline: gsap.core.Timeline, color: PieceColor, was: number, now: number) {
        if (now === was) return
        const key = `flats ${color}`
        const count = this.counts.get(key)
        if (count === undefined) return
        this.roll(timeline, key, now, now > was ? 1 : -1)
        if (count.parentElement === null) return
        // The whole count, rolling digits and all, takes the colour.
        const roll = count.parentElement
        const ink = getComputedStyle(roll).color
        // Not before the count changes: the timeline waits for the move to land.
        const flash = now > was ? FLASH.gain : FLASH.loss
        timeline.set(roll, { color: flash, immediateRender: false }, 0)
        timeline.to(roll, { color: ink, duration: FLASH.fade, ease: 'power1.in' }, FLASH.hold)
        timeline.call(
            () => void gsap.set(roll, { clearProps: 'color' }),
            undefined,
            FLASH.hold + FLASH.fade
        )
    }

    // Each digit that changes slides out of sight as the one replacing it slides into its place,
    // down for a count going down (`way` -1) and up for one going up; the digits that stay put stay
    // still. The count is hidden meanwhile and the digits are drawn over it, right-aligned the same
    // way.
    private roll(timeline: gsap.core.Timeline, key: string, now: number, way: 1 | -1) {
        const count = this.counts.get(key)
        const next = this.nexts.get(key)
        const text = count?.firstChild
        if (count === undefined || next === undefined || text?.nodeType !== Node.TEXT_NODE) return
        const was = text.nodeValue ?? ''
        const shown = String(now)
        const width = Math.max(was.length, shown.length)
        // A digit that goes away leaves a figure space, as wide as a digit.
        const from = was.padStart(width, FIGURE_SPACE)
        const to = shown.padStart(width, FIGURE_SPACE)
        const sliding: { going: HTMLElement; coming: HTMLElement }[] = []
        next.replaceChildren(
            ...[...to].map((digit, index) => {
                const span = document.createElement('span')
                if (digit === from[index]) {
                    span.textContent = digit
                    return span
                }
                span.style.display = 'inline-grid'
                const [going, coming] = [from[index], digit].map((value) => {
                    const part = document.createElement('span')
                    part.style.gridArea = '1 / 1'
                    part.textContent = value
                    return part
                })
                span.append(going, coming)
                sliding.push({ going, coming })
                return span
            })
        )
        const roll = { duration: ROLL.duration, ease: ROLL.ease, immediateRender: true }
        timeline.set(count, { visibility: 'hidden', immediateRender: false }, 0)
        timeline.set(next, { visibility: 'visible', immediateRender: false }, 0)
        for (const { going, coming } of sliding) {
            timeline.fromTo(going, { yPercent: 0 }, { yPercent: -100 * way, ...roll }, 0)
            timeline.fromTo(coming, { yPercent: 100 * way }, { yPercent: 0, ...roll }, 0)
        }
        timeline.call(
            () => {
                text.nodeValue = shown
                gsap.set([count, next], { clearProps: 'visibility' })
                next.replaceChildren()
            },
            undefined,
            ROLL.duration
        )
    }

    private capstoneLeaves(timeline: gsap.core.Timeline, key: string) {
        const slot = this.slots.get(key)
        if (slot === undefined) return
        this.rise(timeline, slot.piece)
        timeline.fromTo(
            slot.outline,
            { opacity: 0 },
            { opacity: 1, duration: LEAVE.duration, ease: 'none', immediateRender: true },
            0
        )
    }

    // Up off its place, fading as it goes.
    private rise(timeline: gsap.core.Timeline, node: Element) {
        timeline.fromTo(
            node,
            { y: 0, opacity: 1 },
            { y: -LEAVE.rise, duration: LEAVE.duration, ease: 'power1.out', immediateRender: true },
            0
        )
        timeline.to(
            node,
            { opacity: 0, duration: LEAVE.duration * (1 - LEAVE.fadeFrom), ease: 'power1.in' },
            LEAVE.duration * LEAVE.fadeFrom
        )
    }

    // Ends any leaving: each card shows its side's reserve in `state`. Svelte rewrites a count only
    // when it differs from the one it last wrote, so a count cut short is put right here.
    private land(state: HydratedTakGameState) {
        this.timeline?.kill()
        this.timeline = undefined
        this.landing?.kill()
        this.landing = undefined
        this.landingTo = undefined
        const board = state.board
        for (const { playerId } of state.players) {
            const color = state.colorOf(playerId)
            for (const tally of TALLIES) {
                const node = this.counts.get(`${tally} ${color}`)
                const text = node?.firstChild
                if (text?.nodeType !== Node.TEXT_NODE) continue
                const value =
                    tally === 'stones' ? board.reserve(color).stones : board.flatCount(color)
                text.nodeValue = String(value)
            }
        }
        for (const next of this.nexts.values()) next.replaceChildren()
        if (!this.moved) return
        this.moved = false
        const nodes: Element[] = [...this.counts.values(), ...this.nexts.values()]
        for (const count of this.counts.values()) {
            if (count.parentElement !== null) nodes.push(count.parentElement)
        }
        for (const { piece, outline } of this.slots.values()) nodes.push(piece, outline)
        if (nodes.length > 0) gsap.set(nodes, { clearProps: 'transform,opacity,visibility,color' })
    }
}

// Whether every count on the cards is the same in both states.
function sameCounts(a: HydratedTakGameState, b: HydratedTakGameState): boolean {
    return a.players.every(({ playerId }) => {
        const color = a.colorOf(playerId)
        const [was, now] = [a.board.reserve(color), b.board.reserve(color)]
        return (
            was.stones === now.stones &&
            was.capstones === now.capstones &&
            a.board.flatCount(color) === b.board.flatCount(color)
        )
    })
}
