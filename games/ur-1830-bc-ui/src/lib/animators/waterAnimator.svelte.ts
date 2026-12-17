import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import type { AnimationContext, TransitionStep } from '@tabletop/frontend-components'
import { WaterworkKind, type HexId, type HydratedUrGameState } from '@tabletop/ur-1830-bc'
import type { UrGameSession } from '$lib/model/session.svelte.js'
import { ACTION_KINDS, STEP_KINDS, listening } from './animation.js'
import {
    hexCentre,
    pieceCentre,
    pointAlong,
    riverStrokes,
    type Point,
    type RiverStroke
} from '$lib/utils/hexGeometry.js'
import {
    OUTFLOW_STRETCH,
    dropsOf,
    heldAt,
    irrigatedOf,
    waterEvents,
    type Drop,
    type DropKey,
    type WaterRoute
} from '$lib/utils/waterScript.js'

// The rainy season played out: each river's drop flows down to the waterworks on it, the water
// they send leaves as discs that follow the canals to the land they irrigate or the pumps they
// reach, and the drops wait and flow together where the rivers meet. Moves without an action
// (undo, stepping through history) slide each drop straight to where it ends up, fading in or
// out the drops that come or go, and show the water on land and pumps as it ends up.

// Seconds for a drop to flow one stretch of river, an area's length.
const FLOW = 0.2
// Discs move at this many board units a second, one after another a little apart.
const DISC_SPEED = 420
const DISC_GAP = 0.09
const DISC_MIN = 0.22
// A disc fades into the pump or drop it reaches.
const FADE = 0.12
// The beat between one thing the water does and the next.
const BEAT = 0.06
// A step without an action ends within QUICK.
const QUICK = 0.18

// Where things sit: the irrigated disc and a pump's held water are placed as in MapTokens.
const PUMP_RISE = 22
export const LAND_DISC = { x: 30, y: -16 }
export const HELD_SPOT = { x: -34, y: -22 }

type Timeline = gsap.core.Timeline
type Step = TransitionStep<HydratedUrGameState, AnimationContext>

export class WaterAnimator {
    // What the board draws. While an action plays they show the water as the action leaves it
    // moment to moment, then the state it ends in.
    drops: Drop[] = $derived.by(() => dropsOf(this.session.gameState))
    held: ReadonlyMap<HexId, number> = $derived.by(() => heldAt(this.session.gameState))
    // The irrigated land, kept with the rest so a disc that lands stays while the actions after
    // it play, before the state they end in is shown.
    irrigated: HexId[] = $derived.by(() => irrigatedOf(this.session.gameState))
    // Discs on their way, present only while an action plays.
    discs: number[] = $state([])

    private readonly strokes = new Map<string, RiverStroke>(
        riverStrokes().map((stroke) => [stroke.id, stroke])
    )
    private readonly dropNodes = new Map<DropKey, SVGGElement>()
    private readonly discNodes = new Map<number, SVGGElement>()
    private readonly listener = (step: Step) => this.present(step)
    private timeline: Timeline | undefined
    private landing: (() => void) | undefined

    constructor(private readonly session: UrGameSession) {}

    readonly attach: Attachment = (element) =>
        listening(this.session, this.listener, () => this.stop())(element)

    // The moving part of a drop, offset from where its state puts it.
    drop(key: DropKey): Attachment<SVGGElement> {
        return (node) => {
            this.dropNodes.set(key, node)
            return () => {
                if (this.dropNodes.get(key) === node) this.dropNodes.delete(key)
            }
        }
    }

    disc(id: number): Attachment<SVGGElement> {
        return (node) => {
            this.discNodes.set(id, node)
            return () => {
                if (this.discNodes.get(id) === node) this.discNodes.delete(id)
            }
        }
    }

    dropPoint(key: DropKey, stretch: number): Point {
        const stroke = this.strokes.get(key)
        if (!stroke) throw Error(`No river stroke ${key}`)
        return pointAlong(stroke, stretch)
    }

    private stop() {
        this.timeline?.kill()
        this.landing?.()
    }

    private async present({ kind, from, to, action, animationContext }: Step) {
        if (from === undefined || !STEP_KINDS.has(kind) || prefersReducedMotion.current) return
        if (action === undefined) return this.settle(from, to, animationContext)
        if (!ACTION_KINDS.has(kind)) return
        const events = waterEvents(from, action)
        if (events.length === 0) return
        this.stop()
        const shown = this.session.gameState

        // Every drop the action shows, those it starts with and those rivers flowing together
        // make, which start empty.
        const start = dropsOf(from)
        const amounts = new Map<DropKey, number>(start.map((drop) => [drop.key, drop.amount]))
        const stretches = new Map<DropKey, number>(start.map((drop) => [drop.key, drop.stretch]))
        for (const event of events) {
            if (event.kind === 'merge' && !stretches.has(event.into)) {
                stretches.set(event.into, 0)
            }
            for (const key of event.kind === 'merge' ? event.keys : []) {
                if (!stretches.has(key)) stretches.set(key, 0)
            }
        }
        const origin = new Map(stretches)
        const held = new Map(heldAt(from))
        this.drops = [...stretches].map(([key, stretch]) => ({
            key,
            stretch,
            amount: amounts.get(key) ?? 0
        }))
        this.held = new Map(held)
        this.irrigated = irrigatedOf(from)
        const discCount = events.reduce(
            (total, event) =>
                total +
                (event.kind === 'send'
                    ? event.routes.length
                    : event.kind === 'return'
                      ? event.amount
                      : 0),
            0
        )
        this.discs = Array.from({ length: discCount }, (_, id) => id)
        await tick()

        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(timeline, 0)
        this.timeline = timeline
        const offsets = new Map<DropKey, Point>()

        // A drop's moving part sits at an offset from where its state draws it.
        const placeDrop = (key: DropKey, stretch: number) => {
            const offset = this.placeDrop(key, origin.get(key) ?? 0, stretch)
            if (offset) offsets.set(key, offset)
        }
        const showDrop = (key: DropKey, shown: boolean, at: number) => {
            const node = this.dropNodes.get(key)
            if (node) timeline.to(node, { opacity: shown ? 1 : 0, duration: FADE }, at)
        }
        const setAmount = (key: DropKey, amount: number, at: number) => {
            const was = amounts.get(key) ?? 0
            amounts.set(key, amount)
            timeline.call(() => this.setDropAmount(key, amount), [], at)
            if (was > 0 !== amount > 0) showDrop(key, amount > 0, at)
        }
        const setHeld = (hexId: HexId, change: number, at: number) => {
            const amount = (held.get(hexId) ?? 0) + change
            held.set(hexId, amount)
            timeline.call(() => this.setHeld(hexId, amount), [], at)
        }
        const flow = (key: DropKey, to: number, at: number): number => {
            const from = stretches.get(key) ?? 0
            stretches.set(key, to)
            const duration = Math.abs(to - from) * FLOW
            if (duration === 0) return at
            const pose = { stretch: from }
            timeline.to(
                pose,
                {
                    stretch: to,
                    duration,
                    ease: 'none',
                    onUpdate: () => placeDrop(key, pose.stretch)
                },
                at
            )
            return at + duration
        }

        // Drops start where their state puts them, empty ones out of sight.
        for (const [key] of stretches) {
            const node = this.dropNodes.get(key)
            if (node) gsap.set(node, { opacity: (amounts.get(key) ?? 0) > 0 ? 1 : 0 })
        }
        for (const node of this.discNodes.values()) gsap.set(node, { opacity: 0 })

        let nextDisc = 0
        let at = 0
        for (const event of events) {
            switch (event.kind) {
                case 'flow':
                case 'wait':
                    at = flow(event.key, event.to, at) + BEAT
                    break
                case 'send': {
                    const dropAt = event.drop
                        ? this.dropPoint(event.drop, stretches.get(event.drop) ?? 0)
                        : undefined
                    let end = at
                    event.routes.forEach((route, order) => {
                        const id = nextDisc++
                        const leave = at + order * DISC_GAP
                        const points = this.routePoints(to, route, dropAt)
                        const arrive = this.moveDisc(timeline, id, points, leave, route.to)
                        end = Math.max(end, arrive)
                        if (event.drop) {
                            const left = (amounts.get(event.drop) ?? 0) - 1
                            setAmount(event.drop, left, leave)
                        } else {
                            setHeld(event.from, -1, leave)
                        }
                        const target = route.path[route.path.length - 1]
                        if (route.to === 'pump') setHeld(target, 1, arrive)
                    })
                    at = end + BEAT
                    break
                }
                case 'return': {
                    const [pump] = event.path
                    const back = event.path[event.path.length - 1]
                    let end = at
                    for (let order = 0; order < event.amount; order++) {
                        const id = nextDisc++
                        const leave = at + order * DISC_GAP
                        const points = [
                            this.heldPoint(pump),
                            ...event.path.slice(1, -1).map(hexCentre),
                            this.tokenPoint(to, back)
                        ]
                        if (event.drop) {
                            points.push(this.dropPoint(event.drop, stretches.get(event.drop) ?? 0))
                        }
                        const arrive = this.moveDisc(timeline, id, points, leave, 'pump')
                        end = Math.max(end, arrive)
                        setHeld(pump, -1, leave)
                        if (event.drop) {
                            setAmount(event.drop, (amounts.get(event.drop) ?? 0) + 1, arrive)
                        } else {
                            setHeld(back, 1, arrive)
                        }
                    }
                    at = end + BEAT
                    break
                }
                case 'merge': {
                    const [first, second] = event.keys
                    const joins = (key: DropKey) => {
                        const stroke = this.strokes.get(key)!
                        return stroke.points.length - 1
                    }
                    // Drops with water flow on to the confluence, the waiting one setting off so
                    // the two arrive together.
                    const running = event.keys.filter((key) => (amounts.get(key) ?? 0) > 0)
                    const times = running.map((key) =>
                        Math.abs(joins(key) - (stretches.get(key) ?? 0))
                    )
                    const longest = Math.max(0, ...times)
                    const arrive = Math.max(
                        at,
                        ...running.map((key, index) =>
                            flow(key, joins(key), at + (longest - times[index]) * FLOW)
                        )
                    )
                    const total = (amounts.get(first) ?? 0) + (amounts.get(second) ?? 0)
                    setAmount(first, 0, arrive)
                    setAmount(second, 0, arrive)
                    setAmount(event.into, total, arrive)
                    at = arrive + FADE + BEAT
                    break
                }
                case 'outflow': {
                    const key = event.key
                    at = flow(key, OUTFLOW_STRETCH, at)
                    showDrop(key, false, at - FADE * 2)
                    at += BEAT
                    break
                }
            }
        }

        const land = () => {
            if (this.landing === land) this.landing = undefined
            if (this.timeline === timeline) this.timeline = undefined
            for (const [key] of offsets) {
                const node = this.dropNodes.get(key)
                node?.removeAttribute('transform')
            }
            for (const node of this.dropNodes.values()) gsap.set(node, { opacity: 1 })
            this.discs = []
            // A switch of view while the water ran has already shown another state.
            if (this.session.gameState !== shown) return
            this.drops = dropsOf(to)
            this.held = heldAt(to)
            this.irrigated = irrigatedOf(to)
        }
        this.landing = land
        animationContext.afterAnimations(land)
    }

    // Without an action: each drop goes straight from where it was to where it ends up.
    private async settle(
        from: HydratedUrGameState,
        to: HydratedUrGameState,
        animationContext: AnimationContext
    ) {
        const before = new Map(dropsOf(from).map((drop) => [drop.key, drop]))
        const after = new Map(dropsOf(to).map((drop) => [drop.key, drop]))
        const keys = [...new Set([...before.keys(), ...after.keys()])]
        const unchanged = keys.every((key) => before.get(key)?.stretch === after.get(key)?.stretch)
        if (unchanged) return

        this.stop()
        const shown = this.session.gameState
        // Every drop either state holds, where it was and with the water it ends with.
        this.drops = keys.map((key) => {
            const was = before.get(key)
            const will = after.get(key)
            return {
                key,
                stretch: (was ?? will)!.stretch,
                amount: (will ?? was)!.amount
            }
        })
        this.held = heldAt(to)
        this.irrigated = irrigatedOf(to)
        await tick()

        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(timeline, 0)
        this.timeline = timeline
        for (const key of keys) {
            const node = this.dropNodes.get(key)
            const was = before.get(key)
            const will = after.get(key)
            if (!node) continue
            if (was && will) {
                const pose = { stretch: was.stretch }
                timeline.to(
                    pose,
                    {
                        stretch: will.stretch,
                        duration: QUICK,
                        ease: 'power1.inOut',
                        onUpdate: () => this.placeDrop(key, was.stretch, pose.stretch)
                    },
                    0
                )
            } else {
                timeline.fromTo(
                    node,
                    { opacity: was ? 1 : 0 },
                    { opacity: was ? 0 : 1, duration: QUICK, immediateRender: true },
                    0
                )
            }
        }

        const land = () => {
            if (this.landing === land) this.landing = undefined
            if (this.timeline === timeline) this.timeline = undefined
            for (const node of this.dropNodes.values()) {
                node.removeAttribute('transform')
                gsap.set(node, { opacity: 1 })
            }
            if (this.session.gameState !== shown) return
            this.drops = dropsOf(to)
        }
        this.landing = land
        animationContext.afterAnimations(land)
    }

    // Offsets a drop's moving part from where its state draws it, at `home`.
    private placeDrop(key: DropKey, home: number, stretch: number): Point | undefined {
        const node = this.dropNodes.get(key)
        if (!node) return undefined
        const start = this.dropPoint(key, home)
        const at = this.dropPoint(key, stretch)
        const offset = { x: at.x - start.x, y: at.y - start.y }
        node.setAttribute('transform', `translate(${offset.x} ${offset.y})`)
        return offset
    }

    private moveDisc(
        timeline: Timeline,
        id: number,
        points: Point[],
        leave: number,
        to: WaterRoute['to']
    ): number {
        const node = this.discNodes.get(id)
        const lengths = points.slice(1).map((point, index) => {
            const before = points[index]
            return Math.hypot(point.x - before.x, point.y - before.y)
        })
        const total = lengths.reduce((sum, length) => sum + length, 0)
        const duration = Math.max(DISC_MIN, total / DISC_SPEED)
        const arrival = leave + duration
        if (!node) return arrival
        const write = (distance: number) => {
            let rest = distance
            for (let index = 0; index < lengths.length; index++) {
                const length = lengths[index]
                if (rest <= length || index === lengths.length - 1) {
                    const t = length === 0 ? 1 : Math.min(rest / length, 1)
                    const a = points[index]
                    const b = points[index + 1]
                    node.setAttribute(
                        'transform',
                        `translate(${a.x + (b.x - a.x) * t} ${a.y + (b.y - a.y) * t})`
                    )
                    return
                }
                rest -= length
            }
        }
        write(0)
        const pose = { distance: 0 }
        timeline.set(node, { opacity: 1 }, leave)
        timeline.to(
            pose,
            {
                distance: total,
                duration,
                ease: 'power1.inOut',
                onUpdate: () => write(pose.distance)
            },
            leave
        )
        // A disc that irrigates land stays on it; one that reaches a pump or a drop joins it.
        if (to !== 'land') timeline.to(node, { opacity: 0, duration: FADE }, arrival)
        return arrival
    }

    private routePoints(state: HydratedUrGameState, route: WaterRoute, dropAt?: Point): Point[] {
        const [from] = route.path
        const target = route.path[route.path.length - 1]
        const points: Point[] = []
        if (dropAt) points.push(dropAt)
        points.push(this.tokenPoint(state, from))
        for (const hexId of route.path.slice(1, -1)) points.push(hexCentre(hexId))
        if (route.to === 'land') {
            const centre = pieceCentre(target)
            points.push({ x: centre.x + LAND_DISC.x, y: centre.y + LAND_DISC.y })
        } else {
            points.push(this.tokenPoint(state, target))
        }
        return points
    }

    private tokenPoint(state: HydratedUrGameState, hexId: HexId): Point {
        const centre = pieceCentre(hexId)
        const pump = state.waterworks.some(
            (waterwork) => waterwork.hexId === hexId && waterwork.kind === WaterworkKind.Pump
        )
        return pump ? { x: centre.x, y: centre.y - PUMP_RISE } : centre
    }

    private heldPoint(hexId: HexId): Point {
        const centre = pieceCentre(hexId)
        return { x: centre.x + HELD_SPOT.x, y: centre.y + HELD_SPOT.y }
    }

    private setDropAmount(key: DropKey, amount: number) {
        this.drops = this.drops.map((drop) => (drop.key === key ? { ...drop, amount } : drop))
    }

    private setHeld(hexId: HexId, amount: number) {
        const held = new Map(this.held)
        if (amount > 0) held.set(hexId, amount)
        else held.delete(hexId)
        this.held = held
    }
}
