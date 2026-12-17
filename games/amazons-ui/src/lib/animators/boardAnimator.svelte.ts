import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import {
    columnOf,
    isMoveAmazon,
    rowOf,
    type Square,
    isShootArrow,
    type Amazon,
    type AmazonId,
    type Arrow,
    type HydratedAmazonsGameState
} from '@tabletop/amazons'
import { assertExists, type Point } from '@tabletop/common'
import type { AmazonsGameSession, MoveInterrupter } from '$lib/model/session.svelte.js'
import { boardView, CELL, type BoardView } from '$lib/board/view.js'
import { amazonHeading } from '$lib/board/looks.js'
import { poseOf, REST, setPose } from './svgPose.js'
import { arrowSink } from '$lib/board/craters.js'

// A page load, a sync with the server or a switch of view shows the board as it is, unmoved.
const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

// An amazon rises a little off her square, glides along her line, and settles with a dip.
const GLIDE = { base: 0.26, perSquare: 0.035, most: 0.56, hop: 0.16, settle: 0.12, dip: 1.6 }
// Seen from straight above she cannot rise up the screen: she grows a little instead.
const FLAT_GLIDE = { swell: 1.07 }
// An arrow leaves her crown, flies in an arc as high as the shot is long, turning to follow it,
// and buries its point in the square, throwing up dust.
const SHOT = {
    base: 0.3,
    perSquare: 0.03,
    most: 0.55,
    from: 0.92,
    // Its middle's height as it strikes, the point already in the stone.
    to: 0.3,
    arc: 0.32,
    lowest: 0.45,
    recoil: 2.4,
    shake: 0.06,
    dust: 0.42
}
const FLAT_SHOT = { swell: 0.45 }
// An amazon turns to face the way she moves or shoots an eighth of a turn at a time, the shorter
// way round, before she sets off or the arrow leaves.
const TURN_STEP = 0.045
// A step without an action ends within QUICK.
const QUICK = 0.18
// A quick arrow taken back rises this far as it fades.
const LIFT = 18
// The motion waits for the board to draw what it moves, but never longer than this.
const DRAW_WAIT = 0.01

type Timeline = gsap.core.Timeline
type Step = TransitionStep<HydratedAmazonsGameState, AnimationContext>

// A puff of dust where an arrow struck, drawn while it settles.
export type Dust = { key: string; at: Point }

// An arrow in the air: its look turned to follow its path, and its shadow on the board.
export type Flight = { id: number }

// An arrow is the same only on the same square: an exploration can shoot another arrow with its
// id elsewhere.
export function arrowKey(arrow: Arrow): string {
    return `${arrow.id}@${arrow.square}`
}

export class BoardAnimator implements MoveInterrupter {
    // What the board draws. A replay plays several actions before the visible state catches up,
    // so each animated action leaves the board as it ended until that state lands.
    amazons: Amazon[] = $derived.by(() => this.session.gameState.board.amazons)
    arrows: Arrow[] = $derived.by(() => this.session.gameState.board.arrows)
    // Amazons on the move, drawn above every other piece until they land.
    moving: ReadonlySet<AmazonId> = $derived.by(() => {
        void this.session.gameState
        return new Set<AmazonId>()
    })
    // Arrows still in the air, shown on their square only as they strike.
    flights: readonly Flight[] = $derived.by(() => {
        void this.session.gameState
        return []
    })
    dust: readonly Dust[] = $derived.by(() => {
        void this.session.gameState
        return []
    })
    // The heading on screen each amazon partway round a turn has reached.
    turning: ReadonlyMap<AmazonId, number> = $derived.by(() => {
        void this.session.gameState
        return new Map()
    })

    private readonly amazonNodes = new Map<AmazonId, { piece?: SVGGElement; body?: SVGGElement }>()
    private readonly arrowNodes = new Map<string, SVGGElement>()
    private readonly scarNodes = new Map<string, SVGGElement>()
    private readonly flierNodes = new Map<number, { body?: SVGGElement; shadow?: SVGGElement }>()
    private readonly dustNodes = new Map<string, SVGGElement>()
    private readonly markNodes = new Set<SVGElement>()
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private readonly tweened = new Set<object>()
    private landMove: (() => void) | undefined
    private timeline: Timeline | undefined
    // The state of a presentation a switch of view left behind.
    private abandoned: HydratedAmazonsGameState | undefined

    constructor(private readonly session: AmazonsGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        this.session.moveInterrupter = this
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            if (this.session.moveInterrupter === this) this.session.moveInterrupter = undefined
            this.stop()
        }
    }

    interrupt() {
        this.stop()
    }

    abandon() {
        if (this.stop()) this.abandoned = this.session.presentingState
    }

    private stop(): boolean {
        const land = this.landMove
        if (land === undefined) return false
        this.timeline?.kill()
        gsap.killTweensOf([...this.tweened])
        land()
        return true
    }

    // An amazon's whole piece, moved along the board, and her body within it, which rises.
    amazon(id: AmazonId, part: 'piece' | 'body'): Attachment<SVGGElement> {
        return (node) => {
            const own = this.amazonNodes.get(id) ?? {}
            own[part] = node
            this.amazonNodes.set(id, own)
            return () => {
                const current = this.amazonNodes.get(id)
                if (current?.[part] !== node) return
                delete current[part]
                if (current.piece === undefined && current.body === undefined) {
                    this.amazonNodes.delete(id)
                }
            }
        }
    }

    arrow(arrow: Arrow): Attachment<SVGGElement> {
        return this.register(this.arrowNodes, arrowKey(arrow))
    }

    // The struck flagstone under an arrow, which breaks as the arrow lands.
    scar(arrow: Arrow): Attachment<SVGGElement> {
        return this.register(this.scarNodes, arrowKey(arrow))
    }

    flier(id: number, part: 'body' | 'shadow'): Attachment<SVGGElement> {
        return (node) => {
            const own = this.flierNodes.get(id) ?? {}
            own[part] = node
            this.flierNodes.set(id, own)
            return () => {
                const current = this.flierNodes.get(id)
                if (current?.[part] === node) delete current[part]
                if (current && current.body === undefined && current.shadow === undefined) {
                    this.flierNodes.delete(id)
                }
            }
        }
    }

    dustPuff(key: string): Attachment<SVGGElement> {
        return this.register(this.dustNodes, key)
    }

    // A choice mark, which fades as the move it led to plays.
    mark: Attachment<SVGElement> = (node) => {
        this.markNodes.add(node)
        return () => {
            this.markNodes.delete(node)
        }
    }

    private register<K>(nodes: Map<K, SVGGElement>, key: K): Attachment<SVGGElement> {
        return (node) => {
            nodes.set(key, node)
            return () => {
                if (nodes.get(key) === node) nodes.delete(key)
            }
        }
    }

    private async onGameStateChange(step: Step) {
        try {
            await this.present(step)
        } catch (error) {
            this.rest(this.session.gameState)
            throw error
        }
    }

    private rest(state: HydratedAmazonsGameState) {
        this.amazons = state.board.amazons
        this.arrows = state.board.arrows
        this.moving = new Set()
        this.flights = []
        this.dust = []
        this.turning = new Map()
    }

    // The heading on screen an amazon shows in this view.
    headingOf(amazon: Amazon, view: BoardView): number {
        return this.turning.get(amazon.id) ?? amazonHeading(view, amazon.facing)
    }

    private async present({ kind, to, from, action, animationContext }: Step) {
        // A player who asks for reduced motion sees each state at rest, as on a page load.
        if (from === undefined || !ANIMATED_KINDS.has(kind) || prefersReducedMotion.current) return
        const presenting = this.session.presentingState
        if (presenting !== undefined && presenting === this.abandoned) return
        this.abandoned = undefined
        const shown = this.session.gameState
        const view = boardView(this.session.flatBoard, this.session.quarterTurns)

        const before = new Map(from.board.amazons.map((amazon) => [amazon.id, amazon.square]))
        const moved = to.board.amazons.filter((amazon) => before.get(amazon.id) !== amazon.square)
        const had = new Set(from.board.arrows.map(arrowKey))
        const has = new Set(to.board.arrows.map(arrowKey))
        const struck = to.board.arrows.filter((arrow) => !had.has(arrowKey(arrow)))
        const pulled = from.board.arrows.filter((arrow) => !has.has(arrowKey(arrow)))
        const gliding = isMoveAmazon(action)
        const shooting = isShootArrow(action)

        // The amazons where they start, lifted above the rest while they move; every arrow
        // either board holds, those struck hidden until they land.
        this.amazons = from.board.amazons
        this.arrows = [...from.board.arrows, ...struck]
        this.moving = new Set(moved.map((amazon) => amazon.id))
        this.flights = shooting ? struck.map((arrow) => ({ id: arrow.id })) : []
        this.dust = shooting
            ? struck.map((arrow) => ({ key: `dust-${arrow.id}`, at: view.centre(arrow.square) }))
            : []
        const drawing = performance.now()
        await tick()
        // The context's timelines run from the moment it is made, just before this listener.
        const timeline = gsap.timeline()
        const wait = Math.min(DRAW_WAIT, (performance.now() - drawing) / 1000)
        animationContext.actionTimeline.add(timeline, wait)
        this.timeline = timeline
        const touched = new Set<SVGElement>()

        this.fadeMarks(timeline, touched)
        // The move or the shot sets off once she faces it.
        const lead = this.turn(from, to, gliding || shooting, view, timeline)
        const after = gsap.timeline()
        timeline.add(after, lead)
        for (const amazon of moved) {
            const start = before.get(amazon.id)
            if (start === undefined) throw Error(`Amazon ${amazon.id} stands somewhere before`)
            const distance = this.squaresBetween(start, amazon.square)
            const delta = this.offset(view, start, amazon.square)
            if (gliding) this.glide(amazon.id, delta, distance, view, after, touched)
            else this.slide(amazon.id, delta, timeline, touched)
        }
        for (const arrow of struck) {
            if (shooting) this.shoot(arrow, to.board.amazonAt(arrow.from), view, after, touched)
            else this.dropIn(arrow, timeline, touched)
        }
        for (const arrow of pulled) this.pullOut(arrow, timeline, touched)

        const land = () => {
            if (this.landMove === land) this.landMove = undefined
            if (this.timeline === timeline) this.timeline = undefined
            this.tweened.clear()
            for (const node of touched) {
                setPose(node, REST)
                gsap.set(node, { clearProps: 'opacity' })
            }
            // A switch of view while the move played has already shown another state, which
            // this move's board must not cover.
            if (this.session.gameState !== shown) {
                this.moving = new Set()
                this.flights = []
                this.dust = []
                this.turning = new Map()
                return
            }
            this.rest(to)
        }
        this.landMove = land
        animationContext.afterAnimations(land)
    }

    private fadeMarks(timeline: Timeline, touched: Set<SVGElement>) {
        for (const node of this.markNodes) {
            touched.add(node)
            this.tweened.add(node)
            timeline.to(node, { opacity: 0, duration: 0.12, ease: 'power1.out' }, 0)
        }
    }

    // Turns each amazon whose facing the step changes: a heading at a time for a move or a shot,
    // otherwise at once. Returns how long the turning takes.
    private turn(
        from: HydratedAmazonsGameState,
        to: HydratedAmazonsGameState,
        stepwise: boolean,
        view: BoardView,
        timeline: Timeline
    ): number {
        const before = new Map(from.board.amazons.map((amazon) => [amazon.id, amazon.facing]))
        let longest = 0
        for (const amazon of to.board.amazons) {
            const facing = before.get(amazon.id)
            if (facing === undefined || facing === amazon.facing) continue
            const start = amazonHeading(view, facing)
            const end = amazonHeading(view, amazon.facing)
            const way = (end - start + 8) % 8 <= 4 ? 1 : -1
            const steps = stepwise ? ((end - start) * way + 8) % 8 : 1
            for (let k = 1; k <= steps; k++) {
                const heading = (start + way * k + 8) % 8
                const reach = () => {
                    this.turning = new Map(this.turning).set(amazon.id, heading)
                }
                timeline.call(reach, undefined, (k - 1) * TURN_STEP)
            }
            longest = Math.max(longest, steps * TURN_STEP)
        }
        return stepwise ? longest : 0
    }

    private squaresBetween(from: Square, to: Square): number {
        return Math.max(Math.abs(columnOf(from) - columnOf(to)), Math.abs(rowOf(from) - rowOf(to)))
    }

    private offset(view: BoardView, from: Square, to: Square): Point {
        const a = view.centre(from)
        const b = view.centre(to)
        return { x: b.x - a.x, y: b.y - a.y }
    }

    private nodesOf(id: AmazonId, touched: Set<SVGElement>) {
        const { piece, body } = this.amazonNodes.get(id) ?? {}
        if (piece === undefined || body === undefined) {
            throw Error(`Amazon ${id} is drawn before she moves`)
        }
        touched.add(piece).add(body)
        this.tweened.add(poseOf(piece)).add(poseOf(body))
        return { piece: poseOf(piece), body: poseOf(body) }
    }

    private glide(
        id: AmazonId,
        delta: Point,
        distance: number,
        view: BoardView,
        timeline: Timeline,
        touched: Set<SVGElement>
    ) {
        const { piece, body } = this.nodesOf(id, touched)
        const time = Math.min(GLIDE.most, GLIDE.base + GLIDE.perSquare * distance)
        timeline.to(piece, { x: delta.x, y: delta.y, duration: time, ease: 'power2.inOut' }, 0)
        if (view.flat) {
            timeline.to(body, { scale: FLAT_GLIDE.swell, duration: time / 2, ease: 'sine.out' }, 0)
            timeline.to(body, { scale: 1, duration: time / 2, ease: 'sine.in' }, time / 2)
        } else {
            const hop = -view.lift(GLIDE.hop)
            timeline.to(body, { y: hop, duration: time * 0.35, ease: 'power2.out' }, 0)
            timeline.to(body, { y: 0, duration: time * 0.45, ease: 'power2.in' }, time * 0.55)
        }
        timeline.to(body, { y: GLIDE.dip, duration: GLIDE.settle / 2, ease: 'sine.out' }, time)
        timeline.to(
            body,
            { y: 0, duration: GLIDE.settle / 2, ease: 'sine.inOut' },
            time + GLIDE.settle / 2
        )
    }

    private slide(id: AmazonId, delta: Point, timeline: Timeline, touched: Set<SVGElement>) {
        const { piece } = this.nodesOf(id, touched)
        timeline.to(piece, { x: delta.x, y: delta.y, duration: QUICK, ease: 'power1.inOut' }, 0)
    }

    private arrowNode(arrow: Arrow, touched: Set<SVGElement>): SVGGElement {
        const node = this.arrowNodes.get(arrowKey(arrow))
        if (node === undefined) throw Error(`Arrow ${arrow.id} is drawn before it moves`)
        touched.add(node)
        this.tweened.add(node).add(poseOf(node))
        return node
    }

    // The arrow's flight, written to its flier and shadow as its progress is set.
    private shoot(
        arrow: Arrow,
        shooter: Amazon | undefined,
        view: BoardView,
        timeline: Timeline,
        touched: Set<SVGElement>
    ) {
        const landed = this.arrowNode(arrow, touched)
        const scar = this.scarNode(arrow, touched)
        const { body, shadow } = this.flierNodes.get(arrow.id) ?? {}
        const dust = this.dustNodes.get(`dust-${arrow.id}`)
        if (body === undefined || shadow === undefined || dust === undefined) {
            throw Error(`Arrow ${arrow.id} is drawn before it flies`)
        }
        for (const node of [body, shadow, dust]) {
            touched.add(node)
            this.tweened.add(node).add(poseOf(node))
        }
        const distance = this.squaresBetween(arrow.from, arrow.square)
        const time = Math.min(SHOT.most, SHOT.base + SHOT.perSquare * distance)
        const start = view.centre(arrow.from)
        const centre = view.centre(arrow.square)
        // Its point goes into the crater's floor.
        const end = { x: centre.x, y: centre.y + arrowSink(view) }
        const span = Math.hypot(end.x - start.x, (end.y - start.y) / view.tilt) / CELL
        const peak = Math.max(SHOT.lowest, SHOT.arc * span + SHOT.from)
        const height = (t: number) =>
            SHOT.from * (1 - t) * (1 - t) + 2 * peak * t * (1 - t) + SHOT.to * t * t
        const place = (t: number): Point => {
            const ground = {
                x: start.x + (end.x - start.x) * t,
                y: start.y + (end.y - start.y) * t
            }
            return view.flat ? ground : { x: ground.x, y: ground.y - view.lift(height(t)) }
        }
        const flierPose = poseOf(body)
        const shadowPose = poseOf(shadow)
        const flat = view.flat
        const fly = {
            at: 0,
            get u() {
                return this.at
            },
            set u(u: number) {
                this.at = u
                const p = place(u)
                const ahead = place(Math.min(1, u + 0.02))
                const behind = place(Math.max(0, u - 0.02))
                const angle = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI
                const up = height(u)
                Object.assign(flierPose, {
                    x: p.x,
                    y: p.y,
                    angle,
                    scale: flat ? 1 + FLAT_SHOT.swell * Math.sin(Math.PI * u) : 1
                })
                const ground = {
                    x: start.x + (end.x - start.x) * u,
                    y: start.y + (end.y - start.y) * u
                }
                const off = flat ? up * 6 : 0
                Object.assign(shadowPose, {
                    x: ground.x + off,
                    y: ground.y + off,
                    scale: 1 / (1 + up * 0.5)
                })
            }
        }
        this.tweened.add(fly)
        gsap.set(landed, { opacity: 0 })
        gsap.set([body, shadow], { opacity: 0 })
        timeline.set([body, shadow], { opacity: 1 }, 0)
        fly.u = 0
        timeline.to(fly, { u: 1, duration: time, ease: 'none' }, 0)
        // The shooter rocks back as she throws.
        assertExists(shooter, 'An arrow is shot by the amazon standing where it came from')
        const { body: thrower } = this.nodesOf(shooter.id, touched)
        timeline.to(thrower, { y: SHOT.recoil, duration: 0.06, ease: 'power1.out' }, 0)
        timeline.to(thrower, { y: 0, duration: 0.16, ease: 'sine.inOut' }, 0.06)
        // The strike: the flier gives way to the arrow standing in the stone, which shudders.
        timeline.set([body, shadow], { opacity: 0 }, time)
        timeline.set(landed, { opacity: 1 }, time)
        if (scar !== undefined) {
            gsap.set(scar, { opacity: 0 })
            timeline.set(scar, { opacity: 1 }, time)
        }
        const shudder = poseOf(landed)
        timeline.fromTo(
            shudder,
            { angle: 3 },
            { angle: 0, duration: SHOT.shake * 3, ease: 'elastic.out(1.2, 0.35)' },
            time
        )
        const puff = poseOf(dust)
        timeline.fromTo(
            dust,
            { opacity: 0.85 },
            { opacity: 0, duration: SHOT.dust, ease: 'power1.in' },
            time
        )
        timeline.fromTo(
            puff,
            { scale: 0.3 },
            { scale: 1, duration: SHOT.dust, ease: 'power2.out' },
            time
        )
    }

    // The scar fades with its arrow; drawn only once the board's pictures are in.
    private scarNode(arrow: Arrow, touched: Set<SVGElement>): SVGGElement | undefined {
        const node = this.scarNodes.get(arrowKey(arrow))
        if (node === undefined) return undefined
        touched.add(node)
        this.tweened.add(node)
        return node
    }

    private dropIn(arrow: Arrow, timeline: Timeline, touched: Set<SVGElement>) {
        const node = this.arrowNode(arrow, touched)
        const scar = this.scarNode(arrow, touched)
        if (scar !== undefined) {
            timeline.fromTo(
                scar,
                { opacity: 0 },
                { opacity: 1, duration: QUICK, ease: 'power1.in', immediateRender: true },
                0
            )
        }
        timeline.fromTo(
            node,
            { opacity: 0 },
            { opacity: 1, duration: QUICK, ease: 'power1.in', immediateRender: true },
            0
        )
        timeline.fromTo(
            poseOf(node),
            { y: -LIFT },
            { y: 0, duration: QUICK, ease: 'power2.in', immediateRender: true },
            0
        )
    }

    private pullOut(arrow: Arrow, timeline: Timeline, touched: Set<SVGElement>) {
        const node = this.arrowNode(arrow, touched)
        const scar = this.scarNode(arrow, touched)
        if (scar !== undefined) {
            timeline.to(scar, { opacity: 0, duration: QUICK, ease: 'power2.in' }, 0)
        }
        timeline.to(poseOf(node), { y: -LIFT, duration: QUICK, ease: 'power1.out' }, 0)
        timeline.to(node, { opacity: 0, duration: QUICK, ease: 'power2.in' }, 0)
    }
}
