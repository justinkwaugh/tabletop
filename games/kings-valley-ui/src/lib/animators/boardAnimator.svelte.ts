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
    EndReason,
    isMovePiece,
    isPushPillar,
    type Cell,
    type HydratedKingsValleyGameState,
    type Piece,
    type PieceId,
    type Pillar
} from '@tabletop/kings-valley'
import type { Point } from '@tabletop/common'
import type { KingsValleyGameSession, MoveInterrupter } from '$lib/model/session.svelte.js'
import { CELL, type BoardView } from '$lib/board/view.js'
import {
    facingOf,
    headingOf,
    lastMoves,
    turnBetween,
    type Move,
    type Turn
} from '$lib/board/facing.js'
import { poseOf, REST, setPose, type Pose } from './svgPose.js'

// A page load, a sync with the server or a switch of view shows the board as it is, unmoved.
const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

// A piece is a heavy thing set going: it rocks back as it is pushed off, gathers speed all the way
// along its line, and slams to a stop against whatever stopped it, which shudders; dust puffs
// where they meet.
const SLIDE = {
    // The time to cross the first cell, and each further one, all gathering speed.
    base: 0.2,
    perCell: 0.075,
    most: 0.6,
    windup: 0.07,
    rockBack: 2.6,
    // How far past its cell the piece carries into the stop, and how it springs back.
    carry: 3.2,
    settle: 0.16,
    // How far the piece it hit is knocked along, and how long it shudders.
    knock: 2.4,
    shudder: 0.3,
    dust: 0.45
}
// A piece turns to face its way before it sets off, the further round the longer, lifting a
// little off the board as it turns.
const TURN = { least: 0.06, half: 0.16, lift: 1.6 }
// A pillar stone grinds a cell along, slowly, shaking as it goes.
const PUSH = { time: 0.5, shake: 0.9 }
// A king come to rest in the valley: the crown's light flares round him.
const CROWNING = { time: 0.9 }
// A trapped king struggles in place.
const STRUGGLE = { time: 0.42, swing: 2.2 }
// A step without an action ends within QUICK.
const QUICK = 0.18
// The motion waits for the board to draw what it moves, but never longer than this.
const DRAW_WAIT = 0.01

type Timeline = gsap.core.Timeline
type Step = TransitionStep<HydratedKingsValleyGameState, AnimationContext>

// A puff of dust where a piece struck, drawn while it settles.
export type Dust = { key: string; at: Point; across: Point }

// The pieces on the move, by their keys, drawn above the rest until they land.
export function pieceKey(piece: Piece): string {
    return `piece-${piece.id}`
}

export function pillarKey(pillar: Pillar): string {
    return `pillar-${pillar.id}`
}

export class BoardAnimator implements MoveInterrupter {
    // What the board draws. A replay plays several actions before the visible state catches up,
    // so each animated action leaves the board as it ended until that state lands.
    pieces: Piece[] = $derived.by(() => this.session.gameState.board.pieces)
    pillars: Pillar[] = $derived.by(() => this.session.gameState.board.pillars)
    moving: ReadonlySet<string> = $derived.by(() => {
        void this.session.gameState
        return new Set<string>()
    })
    dust: readonly Dust[] = $derived.by(() => {
        void this.session.gameState
        return []
    })
    // Each piece's latest move, which is the way it faces, as of the state the pieces stand in.
    moves: ReadonlyMap<PieceId, Move> = $derived.by(() => this.movesAt(this.session.gameState))
    // The heading a piece shows while it turns to set off, by key.
    turning: ReadonlyMap<string, number> = $derived.by(() => {
        void this.session.gameState
        return new Map<string, number>()
    })
    // The valley's flare as a king comes to rest in it.
    crowning: boolean = $derived.by(() => {
        void this.session.gameState
        return false
    })

    private readonly nodes = new Map<string, { piece?: SVGGElement; body?: SVGGElement }>()
    private readonly dustNodes = new Map<string, SVGGElement>()
    private readonly markNodes = new Set<SVGElement>()
    private flareNode: SVGGElement | undefined
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private readonly tweened = new Set<object>()
    private landMove: (() => void) | undefined
    private timeline: Timeline | undefined
    // The state of a presentation a switch of view left behind.
    private abandoned: HydratedKingsValleyGameState | undefined

    constructor(private readonly session: KingsValleyGameSession) {}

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

    // A piece's or pillar's whole node, moved along the board, and its body within it, which
    // rocks and shudders.
    node(key: string, part: 'piece' | 'body'): Attachment<SVGGElement> {
        return (element) => {
            const own = this.nodes.get(key) ?? {}
            own[part] = element
            this.nodes.set(key, own)
            return () => {
                const current = this.nodes.get(key)
                if (current?.[part] !== element) return
                delete current[part]
                if (current.piece === undefined && current.body === undefined)
                    this.nodes.delete(key)
            }
        }
    }

    dustPuff(key: string): Attachment<SVGGElement> {
        return (element) => {
            this.dustNodes.set(key, element)
            return () => {
                if (this.dustNodes.get(key) === element) this.dustNodes.delete(key)
            }
        }
    }

    flare: Attachment<SVGGElement> = (element) => {
        this.flareNode = element
        return () => {
            if (this.flareNode === element) this.flareNode = undefined
        }
    }

    // A choice mark, which fades as the move it led to plays.
    mark: Attachment<SVGElement> = (element) => {
        this.markNodes.add(element)
        return () => {
            this.markNodes.delete(element)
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

    private movesAt(state: HydratedKingsValleyGameState): ReadonlyMap<PieceId, Move> {
        return lastMoves(this.session.actions.slice(0, state.actionCount))
    }

    private rest(state: HydratedKingsValleyGameState) {
        this.pieces = state.board.pieces
        this.moves = this.movesAt(state)
        this.turning = new Map()
        this.pillars = state.board.pillars
        this.moving = new Set()
        this.dust = []
        this.crowning = false
    }

    private async present({ kind, to, from, action, animationContext }: Step) {
        // A player who asks for reduced motion sees each state at rest, as on a page load.
        if (from === undefined || !ANIMATED_KINDS.has(kind) || prefersReducedMotion.current) return
        const presenting = this.session.presentingState
        if (presenting !== undefined && presenting === this.abandoned) return
        this.abandoned = undefined
        const shown = this.session.gameState
        const view = this.session.view

        const runs = [
            ...this.runsOf(from.board.pieces, to.board.pieces, pieceKey),
            ...this.runsOf(from.board.pillars, to.board.pillars, pillarKey)
        ]
        const slide = isMovePiece(action)
            ? runs.find((run) => run.key === `piece-${action.pieceId}`)
            : undefined
        const push = isPushPillar(action)
            ? runs.find((run) => run.key === `pillar-${action.pillarId}`)
            : undefined
        const ending =
            isMovePiece(action) || isPushPillar(action) ? action.metadata?.ending : undefined

        // Every piece where it starts, those on the move lifted above the rest.
        this.pieces = from.board.pieces
        this.pillars = from.board.pillars
        this.moves = this.movesAt(from)
        this.moving = new Set(runs.map((run) => run.key))
        const impact = slide ? this.impactOf(view, from, slide.from, slide.to) : undefined
        this.dust = impact
            ? [{ key: `dust-${slide?.key}`, at: impact.at, across: impact.across }]
            : []
        this.crowning = ending?.reason === EndReason.Valley
        const drawing = performance.now()
        await tick()
        // The context's timelines run from the moment it is made, just before this listener.
        const timeline = gsap.timeline()
        const wait = Math.min(DRAW_WAIT, (performance.now() - drawing) / 1000)
        animationContext.actionTimeline.add(timeline, wait)
        this.timeline = timeline
        const touched = new Set<SVGElement>()

        this.fadeMarks(timeline, touched)
        let landed = 0
        for (const run of runs) {
            const delta = this.offset(view, run.from, run.to)
            if (run === slide && impact && isMovePiece(action)) {
                const turn = turnBetween(
                    facingOf(
                        view,
                        from.board.sideOf(action.pieceId),
                        this.moves.get(action.pieceId)
                    ),
                    headingOf(view, run.from, run.to),
                    view.shape
                )
                const turned = this.turn(run.key, turn, timeline, touched)
                landed = this.slam(
                    run.key,
                    delta,
                    run.distance,
                    impact,
                    view,
                    timeline,
                    touched,
                    turned
                )
            } else if (run === push) {
                landed = this.grind(run.key, delta, timeline, touched)
            } else {
                this.glide(run.key, delta, timeline, touched)
            }
        }
        if (ending && action) {
            const loser =
                ending.reason === EndReason.Trapped
                    ? to.board.kingOf(to.sideOf(to.opponentOf(ending.winnerId)))
                    : undefined
            if (ending.reason === EndReason.Valley) this.crown(landed, timeline, touched)
            if (loser) this.struggle(pieceKey(loser), landed, timeline, touched)
        }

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
                this.turning = new Map()
                this.moving = new Set()
                this.dust = []
                this.crowning = false
                return
            }
            this.rest(to)
        }
        this.landMove = land
        animationContext.afterAnimations(land)
    }

    // Each thing that stands somewhere else in `to`: where from, where to and how many cells.
    private runsOf<T extends { id: number; cell: Cell }>(
        before: readonly T[],
        after: readonly T[],
        keyOf: (thing: T) => string
    ) {
        const at = new Map(before.map((thing) => [thing.id, thing.cell]))
        return after.flatMap((thing) => {
            const start = at.get(thing.id)
            if (start === undefined || start === thing.cell) return []
            return [
                {
                    key: keyOf(thing),
                    from: start,
                    to: thing.cell,
                    distance: this.cellsBetween(start, thing.cell)
                }
            ]
        })
    }

    private cellsBetween(from: Cell, to: Cell): number {
        const geometry = this.session.view.geometry
        const a = geometry.cells[from]
        const b = geometry.cells[to]
        return Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y)))
    }

    private offset(view: BoardView, from: Cell, to: Cell): Point {
        const a = view.centre(from)
        const b = view.centre(to)
        return { x: b.x - a.x, y: b.y - a.y }
    }

    // Where a slide meets its stop, and what it hit: the piece or pillar on the next cell along,
    // or the board's edge, half a cell on.
    private impactOf(view: BoardView, state: HydratedKingsValleyGameState, from: Cell, to: Cell) {
        const heading = view.heading(from, to)
        const end = view.centre(to)
        const reach = 0.36 * CELL
        const at = { x: end.x + heading.x * reach, y: end.y + heading.y * reach * view.tilt }
        const mover = state.board.pieceAt(from)
        const stop = mover ? state.board.slideTo(mover.id, to)?.stop : undefined
        const piece = stop === undefined ? undefined : state.board.pieceAt(stop)
        const pillar = stop === undefined ? undefined : state.board.pillarAt(stop)
        const struck = piece ? pieceKey(piece) : pillar ? pillarKey(pillar) : undefined
        return { at, heading, across: { x: -heading.y, y: heading.x }, struck }
    }

    private fadeMarks(timeline: Timeline, touched: Set<SVGElement>) {
        for (const node of this.markNodes) {
            touched.add(node)
            this.tweened.add(node)
            timeline.to(node, { opacity: 0, duration: 0.12, ease: 'power1.out' }, 0)
        }
    }

    private nodesOf(key: string, touched: Set<SVGElement>): { piece: Pose; body: Pose } {
        const { piece, body } = this.nodes.get(key) ?? {}
        if (piece === undefined || body === undefined)
            throw Error(`${key} is drawn before it moves`)
        touched.add(piece).add(body)
        this.tweened.add(poseOf(piece)).add(poseOf(body))
        return { piece: poseOf(piece), body: poseOf(body) }
    }

    // The piece turns through each heading on its way round to face where it goes, lifted a
    // little off the board meanwhile. Returns when it faces its way.
    private turn(key: string, turn: Turn, timeline: Timeline, touched: Set<SVGElement>): number {
        if (turn.through.length === 0) return 0
        const { body } = this.nodesOf(key, touched)
        const time = TURN.least + ((TURN.half - TURN.least) * Math.abs(turn.sweep)) / 180
        for (const { heading, at } of turn.through) {
            timeline.call(
                () => {
                    this.turning = new Map([[key, heading]])
                },
                undefined,
                at * time
            )
        }
        timeline.to(body, { y: -TURN.lift, duration: time / 2, ease: 'power1.out' }, 0)
        timeline.to(body, { y: 0, duration: time / 2, ease: 'power1.in' }, time / 2)
        return time
    }

    // The slide: rock back, gather speed along the line, carry a little into the stop and spring
    // back as the thing struck is knocked along and shudders. Starts at `begin`; returns when it
    // has settled.
    private slam(
        key: string,
        delta: Point,
        distance: number,
        impact: { at: Point; heading: Point; across: Point; struck: string | undefined },
        view: BoardView,
        timeline: Timeline,
        touched: Set<SVGElement>,
        begin: number
    ): number {
        const { piece, body } = this.nodesOf(key, touched)
        const h = { x: impact.heading.x, y: impact.heading.y * view.tilt }
        const time = Math.min(SLIDE.most, SLIDE.base + SLIDE.perCell * (distance - 1))
        timeline.to(
            body,
            {
                x: -h.x * SLIDE.rockBack,
                y: -h.y * SLIDE.rockBack,
                duration: SLIDE.windup,
                ease: 'power1.out'
            },
            begin
        )
        timeline.to(
            body,
            { x: 0, y: 0, duration: SLIDE.windup, ease: 'power1.in' },
            begin + SLIDE.windup
        )
        const start = begin + SLIDE.windup
        timeline.to(piece, { x: delta.x, y: delta.y, duration: time, ease: 'power2.in' }, start)
        const hit = start + time
        // Into the stop and back.
        timeline.to(
            body,
            { x: h.x * SLIDE.carry, y: h.y * SLIDE.carry, duration: 0.045, ease: 'power2.out' },
            hit
        )
        timeline.to(body, { x: 0, y: 0, duration: SLIDE.settle, ease: 'back.out(3)' }, hit + 0.045)
        if (impact.struck !== undefined && this.nodes.has(impact.struck)) {
            const { body: struck } = this.nodesOf(impact.struck, touched)
            timeline.to(
                struck,
                { x: h.x * SLIDE.knock, y: h.y * SLIDE.knock, duration: 0.05, ease: 'power2.out' },
                hit
            )
            timeline.to(
                struck,
                { x: 0, y: 0, duration: SLIDE.shudder, ease: 'elastic.out(1.4, 0.3)' },
                hit + 0.05
            )
        }
        const puff = this.dustNodes.get(`dust-${key}`)
        if (puff !== undefined) {
            touched.add(puff)
            this.tweened.add(puff).add(poseOf(puff))
            timeline.fromTo(
                puff,
                { opacity: 0 },
                { opacity: 0.9, duration: 0.03, immediateRender: true },
                hit
            )
            timeline.to(puff, { opacity: 0, duration: SLIDE.dust, ease: 'power1.in' }, hit + 0.03)
            timeline.fromTo(
                poseOf(puff),
                { scale: 0.35 },
                { scale: 1, duration: SLIDE.dust, ease: 'power2.out', immediateRender: true },
                hit
            )
        }
        return hit + SLIDE.settle
    }

    // A pillar dragged a cell along, grinding: slow to start and stop, shaking across its way.
    private grind(key: string, delta: Point, timeline: Timeline, touched: Set<SVGElement>): number {
        const { piece, body } = this.nodesOf(key, touched)
        timeline.to(piece, { x: delta.x, y: delta.y, duration: PUSH.time, ease: 'power1.inOut' }, 0)
        const grinding = {
            at: 0,
            get u() {
                return this.at
            },
            set u(u: number) {
                this.at = u
                body.x = Math.sin(u * Math.PI * 14) * PUSH.shake * Math.sin(u * Math.PI)
            }
        }
        this.tweened.add(grinding)
        timeline.to(grinding, { u: 1, duration: PUSH.time, ease: 'none' }, 0)
        return PUSH.time
    }

    // A move without its action: straight there, quickly.
    private glide(key: string, delta: Point, timeline: Timeline, touched: Set<SVGElement>) {
        const { piece } = this.nodesOf(key, touched)
        timeline.to(piece, { x: delta.x, y: delta.y, duration: QUICK, ease: 'power1.inOut' }, 0)
    }

    // The valley's light flares round the king who reached it.
    private crown(at: number, timeline: Timeline, touched: Set<SVGElement>) {
        const node = this.flareNode
        if (node === undefined) return
        touched.add(node)
        this.tweened.add(node).add(poseOf(node))
        timeline.fromTo(
            node,
            { opacity: 0 },
            { opacity: 1, duration: 0.12, immediateRender: true },
            at
        )
        timeline.fromTo(
            poseOf(node),
            { scale: 0.4 },
            { scale: 1.15, duration: CROWNING.time, ease: 'power2.out', immediateRender: true },
            at
        )
        timeline.to(
            node,
            { opacity: 0, duration: CROWNING.time * 0.6, ease: 'power1.in' },
            at + CROWNING.time * 0.4
        )
    }

    // A trapped king rocks side to side against the pieces round him.
    private struggle(key: string, at: number, timeline: Timeline, touched: Set<SVGElement>) {
        if (!this.nodes.has(key)) return
        const { body } = this.nodesOf(key, touched)
        const step = STRUGGLE.time / 6
        for (let k = 0; k < 6; k++) {
            const x = k === 5 ? 0 : (k % 2 === 0 ? 1 : -1) * STRUGGLE.swing * (1 - k / 6)
            timeline.to(body, { x, duration: step, ease: 'sine.inOut' }, at + k * step)
        }
    }
}
