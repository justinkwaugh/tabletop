import { getContext, setContext, tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import {
    visualClientRect,
    type AnimationContext,
    type TransitionKind,
    type TransitionStep
} from '@tabletop/frontend-components'
import type { HydratedMexicaGameState } from '@tabletop/mexica'
import type { MexicaGameSession, MoveInterrupter } from '$lib/model/session.svelte.js'

// An action token taken flies as its mask from the supply on the board to the player's plot;
// one spent, or a take undone, flies back. The mask lifts, arcs over and drops into place, a
// little larger at the top of its arc.

const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

// Seconds: a flight with an action, one without, and the gap between two masks flying together.
const FLIGHT = 0.6
const QUICK = 0.18
const STAGGER = 0.08
// Pixels the arc rises above the straight path, at most and as a share of its length, and how
// much the mask swells at its top.
const ARC = { most: 70, share: 0.3, swell: 0.25 }
// How far inside the screen's edge a plot off it is met.
const EDGE = 14

type Step = TransitionStep<HydratedMexicaGameState, AnimationContext>

// A mask in flight between two masks on the page, and where they were as it set off: centres
// and sizes in screen pixels.
export type Flier = { id: number; from: End; to: End }
type End = { node: Element; spot: Spot }
type Spot = { x: number; y: number; size: number }

const KEY = Symbol('mexica-token-flights')

export function setTokenFlights(flights: TokenFlights) {
    setContext(KEY, flights)
}

export function getTokenFlights(): TokenFlights | undefined {
    return getContext<TokenFlights | undefined>(KEY)
}

export class TokenFlights implements MoveInterrupter {
    fliers: readonly Flier[] = $state.raw([])

    private supply: Element | undefined
    private readonly cards = new Map<string, Set<Element>>()
    private readonly nodes = new Map<number, HTMLElement>()
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    // The flights under way, their own timeline in the move's, so landing can stop them before
    // the move's timeline has started.
    private running: gsap.core.Timeline | undefined
    private made = 0

    constructor(private readonly session: MexicaGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        this.session.moveInterrupters.add(this)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.session.moveInterrupters.delete(this)
            this.land()
        }
    }

    // A change of the board's view moves the supply the masks fly to or from: they land at once,
    // as the board's move does.
    interrupt() {
        this.land()
    }

    abandon() {
        this.land()
    }

    // The supply tray's mask on the board.
    readonly supplyMask: Attachment<Element> = (node) => {
        this.supply = node
        return () => {
            if (this.supply === node) this.supply = undefined
        }
    }

    // A player's tokens, on their plot and in the phone's strip of plots.
    cardMask(playerId: string): Attachment<Element> {
        return (node) => {
            const nodes = this.cards.get(playerId) ?? new Set<Element>()
            this.cards.set(playerId, nodes)
            nodes.add(node)
            return () => {
                nodes.delete(node)
            }
        }
    }

    // The one on screen, as a phone shows the strip or the plots beside the board.
    private cardOf(playerId: string): Element | undefined {
        const nodes = [...(this.cards.get(playerId) ?? [])]
        const onScreen = (node: Element) => {
            const rect = node.getBoundingClientRect()
            return rect.width > 0 && rect.right > 0 && rect.left < window.innerWidth
        }
        return nodes.find(onScreen) ?? nodes[0]
    }

    flier(id: number): Attachment<HTMLElement> {
        return (node) => {
            this.nodes.set(id, node)
            return () => {
                if (this.nodes.get(id) === node) this.nodes.delete(id)
            }
        }
    }

    private async onGameStateChange({ kind, from, to, action, animationContext }: Step) {
        if (from === undefined || !ANIMATED_KINDS.has(kind)) return
        if (this.session.presentationAbandoned) return
        const supplyNode = this.supply
        const supplySpot = this.spotOf(supplyNode)
        if (supplyNode === undefined || supplySpot === undefined) return
        const supply = { node: supplyNode, spot: supplySpot }
        const flights: { from: End; to: End }[] = []
        for (const player of to.players) {
            const cardNode = this.cardOf(player.playerId)
            const cardSpot = this.spotOf(cardNode)
            if (cardNode === undefined || cardSpot === undefined) continue
            const card = { node: cardNode, spot: cardSpot }
            const change = player.actionTokens - from.getPlayerState(player.playerId).actionTokens
            for (let n = 0; n < Math.abs(change); n++) {
                flights.push(change > 0 ? { from: supply, to: card } : { from: card, to: supply })
            }
        }
        if (flights.length === 0) return

        this.fliers = flights.map((flight) => ({ id: this.made++, ...flight }))
        await tick()
        const quick = action === undefined
        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(timeline, 0)
        this.running = timeline
        for (const [index, flier] of this.fliers.entries()) {
            const node = this.nodes.get(flier.id)
            if (node === undefined) continue
            this.fly(node, flier, quick, timeline, index * (quick ? 0 : STAGGER))
        }
        animationContext.afterAnimations(() => this.land())
    }

    private fly(
        node: HTMLElement,
        { from, to }: Flier,
        quick: boolean,
        timeline: gsap.core.Timeline,
        at: number
    ) {
        const arc = quick
            ? 0
            : Math.min(
                  ARC.most,
                  Math.hypot(to.spot.x - from.spot.x, to.spot.y - from.spot.y) * ARC.share
              )
        // Drawn at its largest and scaled down, so its layer is never stretched.
        const largest = Math.max(from.spot.size, to.spot.size) * (quick ? 1 : 1 + ARC.swell)
        node.style.width = `${largest}px`
        node.style.height = `${largest}px`
        const progress = { u: 0 }
        const write = () => {
            // Each end where it is now: a zoom, a pan or a scroll moves the mask it flies from or
            // to while it is on its way.
            const a = this.spotOf(from.node) ?? from.spot
            const b = this.spotOf(to.node) ?? to.spot
            const u = progress.u
            const x = a.x + (b.x - a.x) * u
            const y = a.y + (b.y - a.y) * u - arc * 4 * u * (1 - u)
            const swell = quick ? 1 : 1 + ARC.swell * 4 * u * (1 - u)
            const size = (a.size + (b.size - a.size) * u) * swell
            node.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px) scale(${size / largest})`
        }
        write()
        timeline.to(
            progress,
            {
                u: 1,
                duration: quick ? QUICK : FLIGHT,
                ease: quick ? 'power1.out' : 'power1.inOut',
                onUpdate: write
            },
            at
        )
    }

    private land() {
        this.running?.kill()
        this.running = undefined
        this.fliers = []
    }

    // The centre and size of a mask on screen; a plot scrolled off the screen, as on a phone, is
    // met at the screen's edge beside it. The supply's mask is inside the board's view-scale zoom,
    // which older Safari leaves out of getBoundingClientRect.
    private spotOf(node: Element | undefined): Spot | undefined {
        if (node === undefined || !node.isConnected) return undefined
        const rect = visualClientRect(node)
        if (rect.width === 0) return undefined
        const clamp = (value: number, most: number) => Math.min(Math.max(value, EDGE), most - EDGE)
        return {
            x: clamp(rect.left + rect.width / 2, window.innerWidth),
            y: clamp(rect.top + rect.height / 2, window.innerHeight),
            size: Math.max(rect.width, rect.height)
        }
    }
}
