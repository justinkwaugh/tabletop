import { getContext, setContext, tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import {
    visualClientRect,
    type AnimationContext,
    type TransitionKind,
    type TransitionStep
} from '@tabletop/frontend-components'
import {
    isExplore,
    isHarvest,
    type Good,
    type HexId,
    type HydratedAntiquityGameState
} from '@tabletop/antiquity'
import { hexCenter, type Box, type Point } from '$lib/map/mapShape.js'
import type { AntiquityGameSession } from '$lib/model/session.svelte.js'

const ANIMATED: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'history'
])

// Seconds.
const FLIGHT = 0.65
const DEPARTURES = 0.5
const LOOK = 0.7
// Pixels.
export const FLIER_SIZE = 30
const EDGE = 16

type Step = TransitionStep<HydratedAntiquityGameState, AnimationContext>
type Flight = { good: Good; hex: HexId; playerId: string }
export type Flier = Flight & { id: number }

const KEY = Symbol('antiquity-goods-flights')

export function setGoodsFlights(flights: GoodsFlights) {
    setContext(KEY, flights)
}

export function getGoodsFlights(): GoodsFlights {
    return getContext<GoodsFlights>(KEY)
}

export class GoodsFlights {
    fliers: readonly Flier[] = $state.raw([])

    private map: { node: SVGElement; box: Box } | undefined
    private frame: Element | undefined
    private readonly cards = new Map<string, Element>()
    private readonly slots = new Map<Good, Element>()
    private readonly nodes = new Map<number, HTMLElement>()
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private made = 0

    constructor(private readonly session: AntiquityGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.fliers = []
        }
    }

    mapNode(box: Box): Attachment<SVGElement> {
        return (node) => {
            this.map = { node, box }
            return () => {
                if (this.map?.node === node) this.map = undefined
            }
        }
    }

    readonly frameNode: Attachment = (node) => {
        this.frame = node
        return () => {
            if (this.frame === node) this.frame = undefined
        }
    }

    card(playerId: string): Attachment {
        return registered(this.cards, playerId)
    }

    slot(good: Good): Attachment {
        return registered(this.slots, good)
    }

    flier(id: number): Attachment<HTMLElement> {
        return registered(this.nodes, id)
    }

    private flightsOf(action: Step['action']): Flight[] {
        if (isHarvest(action)) {
            return (action.metadata?.players ?? []).flatMap(({ playerId, producers }) =>
                producers.flatMap(({ good, hexes }) =>
                    hexes.map((hex) => ({ good, hex, playerId }))
                )
            )
        }
        if (isExplore(action) && action.metadata?.good) {
            const { hex, playerId, metadata } = action
            return [{ good: metadata.good, hex, playerId }]
        }
        return []
    }

    private async onGameStateChange({ kind, action, animationContext }: Step) {
        if (!action || !ANIMATED.has(kind)) return
        const flights = this.flightsOf(action).filter(({ hex }) => this.startOf(hex))
        if (flights.length === 0) return

        this.fliers = flights.map((flight) => ({ ...flight, id: this.made++ }))
        await tick()
        const look = isExplore(action) ? LOOK : 0
        const apart = DEPARTURES / flights.length
        for (const [index, { id, hex, good, playerId }] of this.fliers.entries()) {
            const node = this.nodes.get(id)
            const start = this.startOf(hex)
            const end = this.endOf(playerId, good)
            if (!node || !start || !end) continue
            const at = look + index * apart
            const timeline = animationContext.actionTimeline
            timeline.set(node, { x: start.x, y: start.y, opacity: 0 }, 0)
            timeline.to(node, { opacity: 1, duration: 0.12 }, look > 0 ? 0 : at)
            timeline.to(node, { x: end.x, y: end.y, duration: FLIGHT, ease: 'power2.inOut' }, at)
            timeline.to(node, { opacity: 0, duration: 0.12 }, at + FLIGHT)
        }
        animationContext.afterAnimations(() => {
            this.fliers = []
        })
    }

    private startOf(hex: HexId): Point | undefined {
        if (!this.map || !this.frame) return undefined
        const { node, box } = this.map
        const rect = visualClientRect(node)
        const bounds = this.frame.getBoundingClientRect()
        const center = hexCenter(hex)
        const x = rect.left + ((center.x - box.x) / box.width) * rect.width
        const y = rect.top + ((center.y - box.y) / box.height) * rect.height
        const inside = x > bounds.left && x < bounds.right && y > bounds.top && y < bounds.bottom
        return inside ? { x, y } : undefined
    }

    private endOf(playerId: string, good: Good): Point | undefined {
        const own = playerId === this.session.me?.playerId
        const node = (own ? this.slots.get(good) : undefined) ?? this.cards.get(playerId)
        // The cards are not drawn behind another tab.
        if (!node) return { x: -EDGE, y: window.innerHeight / 2 }
        const rect = node.getBoundingClientRect()
        const clamp = (value: number, most: number) => Math.min(Math.max(value, EDGE), most - EDGE)
        return {
            x: clamp(rect.left + rect.width / 2, window.innerWidth),
            y: clamp(rect.top + rect.height / 2, window.innerHeight)
        }
    }
}

function registered<K, N extends Element>(nodes: Map<K, N>, key: K): Attachment<N> {
    return (node) => {
        nodes.set(key, node)
        return () => {
            if (nodes.get(key) === node) nodes.delete(key)
        }
    }
}
