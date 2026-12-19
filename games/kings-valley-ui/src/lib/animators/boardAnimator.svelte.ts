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
    otherSide,
    type Cell,
    type HydratedKingsValleyGameState,
    type Piece,
    type PieceId,
    type Pillar,
    type Side
} from '@tabletop/kings-valley'
import { Color, type Point } from '@tabletop/common'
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
import { KNOCK_TIPS, lookSheetOf, pieceLook } from '$lib/board/looks.js'
import { LOOK_SHEETS } from '$lib/board/pieceLooks.js'
import { poseOf, REST, setPose, type Pose } from './svgPose.js'

// A page load or a switch of view shows the board as it is, unmoved. A sync with the server moves
// the pieces as any other change does, so a move missed while away, or one the server turned back,
// can be followed; one the framework restores silently never reaches the animator.
const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'reconciliation',
    'undo',
    'history',
    'exploration',
    'edit'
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
    shudder: 0.3
}
// Where a piece strikes something on dry ground: puffs of dust billowing out both ways along the
// ground from where they meet, a few rising in the middle, and grit kicked out.
const POOF = { puffs: 10, rising: 1, grit: 5, spread: 0.45, opacity: 0.7 }
// With nothing to strike, at the board's edge, the piece skids to a stop: this much longer on its
// way, skidding over the last `cells` of it (at most `share` of the way), leaning on by `lean`
// degrees as it skids and rocking back as it halts.
const SKID = { longer: 1.2, cells: 0.7, share: 0.45, lean: 7 }
// What a piece throws up as it goes: spray where it runs through water, `perCell` drops a cell at
// full speed and a burst ahead where it stops in it; dust from the ground where it skids.
const SPRAY = { perCell: 40, mist: 10, burst: 22, flight: 0.34, lift: 12, reach: 0.4, puffs: 14 }
// A piece turns to face its way before it sets off, the further round the longer, lifting a
// little off the board as it turns.
const TURN = { least: 0.06, half: 0.16, lift: 1.6 }
// A pillar stone grinds a cell along, slowly, shaking as it goes.
const PUSH = { time: 0.5, shake: 0.9 }
// The kings' crests, the stag's antlers and the dragon's wings, reach past their cells, high over
// the soldiers' heads. A king sliding by the other king knocks him if their crests come together
// on the way: he tips on his base away from the slider's line and along it, the harder the faster
// the slider goes, and the slider rocks back from the blow. `angle` is the tip in degrees, reached
// in `out` seconds, and he springs back to and fro for `settle` seconds. `crest` shrinks a crest
// from its look's outline to what it carries solidly, and `drawn` is how much nearer, in cells, a
// king drawn in front of the other counts.
const KNOCK = {
    angle: 32,
    recoil: 0.45,
    out: 0.06,
    settle: 0.93,
    crest: 0.92,
    drawn: 0.25
}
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

// A king knocked by the other's crest: how far along its way the slider is when they meet, from 0
// to 1, and which way he is knocked, a unit in the board's plane as the screen shows it.
type Passing = { key: string; along: number; away: Point }

// A drop of spray or a puff of dust thrown up `along` a slide's way, from 0 to 1: from where on
// screen to where, rising how high, for how long, and whether it falls behind the piece.
export type Particle = {
    key: string
    kind: 'drop' | 'mist' | 'dust' | 'poof' | 'grit'
    along: number
    from: Point
    to: Point
    rise: number
    flight: number
    size: number
    // Drawn behind every piece, in front of them all, or among them where a blow lands: in front
    // of the farther of the two pieces that meet and behind the nearer.
    layer: 'behind' | 'front' | 'impact'
}

// How a slide goes: its time, and the share of that time and the speed, 0 to 1, at each share of
// its way.
type Motion = {
    time: number
    strikes: boolean
    skid: number
    timeAt: (along: number) => number
    speedAt: (along: number) => number
}

// A piece's or pillar's key, which names its nodes and its depth while it moves.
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
    // Where each thing on the move stands among the rest, by key: the depth the board draws it
    // at, which follows it along its way.
    depths: ReadonlyMap<string, number> = $derived.by(() => {
        void this.session.gameState
        return new Map<string, number>()
    })
    particles: readonly Particle[] = $derived.by(() => {
        void this.session.gameState
        return []
    })
    // The key of what the dust of a blow is drawn just in front of: the farther of the two that
    // meet.
    impactAfter: string | undefined = $derived.by(() => {
        void this.session.gameState
        return undefined
    })
    // Each piece's latest move, which is the way it faces, as of the state the pieces stand in.
    moves: ReadonlyMap<PieceId, Move> = $derived.by(() => this.movesAt(this.session.gameState))
    // The heading a piece shows while it turns to set off, by key.
    turning: ReadonlyMap<string, number> = $derived.by(() => {
        void this.session.gameState
        return new Map<string, number>()
    })
    // How far, in degrees, a king knocked by the other's crest has tipped towards the viewer, or
    // away if less than 0, by key.
    tipping: ReadonlyMap<string, number> = $derived.by(() => {
        void this.session.gameState
        return new Map<string, number>()
    })
    // The valley's flare as a king comes to rest in it.
    crowning: boolean = $derived.by(() => {
        void this.session.gameState
        return false
    })

    private readonly nodes = new Map<string, { piece?: SVGGElement; body?: SVGGElement }>()
    private readonly particleNodes = new Map<string, SVGGElement>()
    private readonly markNodes = new Set<SVGElement>()
    private readonly markSetNodes = new Set<SVGElement>()
    private flareNode: SVGGElement | undefined
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private readonly tweened = new Set<object>()
    private landMove: (() => void) | undefined
    private timeline: Timeline | undefined
    // The state of a presentation a switch of view left behind.
    private abandoned: HydratedKingsValleyGameState | undefined
    // The moves as of the state the step being shown arrives at.
    private carried: { count: number; moves: ReadonlyMap<PieceId, Move> } | undefined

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

    particle(key: string): Attachment<SVGGElement> {
        return (element) => {
            this.particleNodes.set(key, element)
            return () => {
                if (this.particleNodes.get(key) === element) this.particleNodes.delete(key)
            }
        }
    }

    flare: Attachment<SVGGElement> = (element) => {
        this.flareNode = element
        return () => {
            if (this.flareNode === element) this.flareNode = undefined
        }
    }

    // A choice mark under one piece, which fades as the move it led to plays.
    mark: Attachment<SVGElement> = (element) => {
        this.markNodes.add(element)
        return () => {
            this.markNodes.delete(element)
        }
    }

    // The choice marks spread over many cells, which go as the move starts: a fade of the whole
    // set would be drawn offscreen at the board's size on a phone.
    markSet: Attachment<SVGElement> = (element) => {
        this.markSetNodes.add(element)
        return () => {
            this.markSetNodes.delete(element)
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

    // The moves as of `state`. The session publishes its actions only with the state on show, so
    // a state that a replay of several actions reaches ahead of it takes the moves the replay has
    // carried there, step by step.
    private movesAt(state: HydratedKingsValleyGameState): ReadonlyMap<PieceId, Move> {
        const published = this.session.actions
        if (state.actionCount <= published.length) {
            return lastMoves(published.slice(0, state.actionCount))
        }
        return this.carried?.count === state.actionCount ? this.carried.moves : lastMoves(published)
    }

    private rest(state: HydratedKingsValleyGameState) {
        this.pieces = state.board.pieces
        this.moves = this.movesAt(state)
        this.turning = new Map()
        this.tipping = new Map()
        this.pillars = state.board.pillars
        this.depths = new Map()
        this.particles = []
        this.impactAfter = undefined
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
        // Pieces join the board only once its pictures are decoded; a change that comes before
        // then is shown at rest, as the board first appears.
        if (runs.some((run) => !this.nodes.has(run.key))) return
        const slide = isMovePiece(action)
            ? runs.find((run) => run.key === `piece-${action.pieceId}`)
            : undefined
        const push = isPushPillar(action)
            ? runs.find((run) => run.key === `pillar-${action.pillarId}`)
            : undefined
        const ending =
            isMovePiece(action) || isPushPillar(action) ? action.metadata?.ending : undefined

        // Every piece where it starts.
        this.pieces = from.board.pieces
        this.pillars = from.board.pillars
        this.moves = this.movesAt(from)
        this.carried =
            action && to.actionCount === from.actionCount + 1
                ? { count: to.actionCount, moves: new Map([...this.moves, ...lastMoves([action])]) }
                : undefined
        this.depths = new Map(runs.map((run) => [run.key, view.depthOf(run.from)]))
        // The throne room's floor is walled round, so a slide to its edge strikes the wall.
        const walled = this.session.boardStyle === 'throne'
        const impact = slide ? this.impactOf(view, from, slide.from, slide.to, walled) : undefined
        const motion =
            slide && impact ? BoardAnimator.motionOf(impact.strikes, slide.distance) : undefined
        // A blow's dust lies among the pieces, between the two that meet; against the wall,
        // which the board's picture draws under every piece, behind the piece if the wall is
        // farther off than it and in front if nearer.
        const dustLayer: Particle['layer'] =
            impact?.blocker !== undefined
                ? 'impact'
                : (impact?.heading.y ?? 0) < 0
                  ? 'behind'
                  : 'front'
        this.particles =
            slide && motion && impact
                ? this.particlesOf(
                      view,
                      slide.key,
                      slide.from,
                      slide.to,
                      motion,
                      impact.at,
                      dustLayer
                  )
                : []
        this.impactAfter =
            slide && impact?.blocker !== undefined
                ? impact.farther
                    ? impact.blocker
                    : slide.key
                : undefined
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
        this.follow(view, from, runs, timeline)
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
                const passing = from.board.isKing(action.pieceId)
                    ? this.crestsMeeting(view, from, action.pieceId, run, impact.struck)
                    : []
                landed = this.slam(
                    run.key,
                    delta,
                    motion ?? BoardAnimator.motionOf(impact.strikes, run.distance),
                    impact,
                    passing,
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
                    ? to.board.kingOf(otherSide(to.sideOf(ending.winnerId)))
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
                gsap.set(node, { clearProps: 'opacity,visibility' })
            }
            // A switch of view while the move played has already shown another state, which
            // this move's board must not cover.
            if (this.session.gameState !== shown) {
                this.turning = new Map()
                this.tipping = new Map()
                this.depths = new Map()
                this.particles = []
                this.impactAfter = undefined
                this.impactAfter = undefined
                this.crowning = false
                return
            }
            this.rest(to)
        }
        this.landMove = land
        animationContext.afterAnimations(land)
    }

    // A thing on the move passes in front of what stands behind it and behind what stands in
    // front, so its depth follows it. The board is redrawn only as it passes something.
    private follow(
        view: BoardView,
        from: HydratedKingsValleyGameState,
        runs: readonly { key: string; from: Cell }[],
        timeline: Timeline
    ) {
        const moving = new Set(runs.map((run) => run.key))
        const still = [
            ...from.board.pieces.filter((piece) => !moving.has(pieceKey(piece))),
            ...from.board.pillars.filter((pillar) => !moving.has(pillarKey(pillar)))
        ]
            .map((thing) => thing.cell)
            .concat([...view.geometry.fixedPillars])
            .map((cell) => view.depthOf(cell))
        const passed = (depth: number) => still.filter((other) => other < depth).length
        const followed = runs.map((run) => ({
            key: run.key,
            start: view.centre(run.from),
            passed: passed(view.depthOf(run.from))
        }))
        const depthOf = (run: (typeof followed)[number]) => {
            const node = this.nodes.get(run.key)?.piece
            const { x, y } = node === undefined ? { x: 0, y: 0 } : poseOf(node)
            return view.depthAt({ x: run.start.x + x, y: run.start.y + y })
        }
        timeline.eventCallback('onUpdate', () => {
            let changed = false
            for (const run of followed) {
                const now = passed(depthOf(run))
                if (now === run.passed) continue
                run.passed = now
                changed = true
            }
            if (changed) this.depths = new Map(followed.map((run) => [run.key, depthOf(run)]))
        })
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
    private impactOf(
        view: BoardView,
        state: HydratedKingsValleyGameState,
        from: Cell,
        to: Cell,
        walled: boolean
    ) {
        const heading = view.heading(from, to)
        const end = view.centre(to)
        const reach = 0.36 * CELL
        const at = { x: end.x + heading.x * reach, y: end.y + heading.y * reach * view.tilt }
        const mover = state.board.pieceAt(from)
        const stop = mover ? state.board.slideTo(mover.id, to)?.stop : undefined
        const piece = stop === undefined ? undefined : state.board.pieceAt(stop)
        const pillar = stop === undefined ? undefined : state.board.pillarAt(stop)
        const struck = piece ? pieceKey(piece) : pillar ? pillarKey(pillar) : undefined
        // Stopped by something on the next cell, a piece or a pillar, fixed or not, rather than
        // by the board's edge.
        const strikes = stop !== undefined || walled
        // What stopped it as the board draws it, a fixed pillar too, and whether it stands
        // farther off than the piece that struck it.
        const blocker = struck ?? (stop === undefined ? undefined : `fixed-${stop}`)
        const farther = stop !== undefined && view.depthOf(stop) < view.depthOf(to)
        return {
            at,
            heading,
            across: { x: -heading.y, y: heading.x },
            struck,
            strikes,
            blocker,
            farther
        }
    }

    private fadeMarks(timeline: Timeline, touched: Set<SVGElement>) {
        for (const node of this.markNodes) {
            touched.add(node)
            this.tweened.add(node)
            timeline.to(node, { opacity: 0, duration: 0.12, ease: 'power1.out' }, 0)
        }
        for (const node of this.markSetNodes) {
            touched.add(node)
            timeline.set(node, { visibility: 'hidden' }, 0)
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

    // The slide: rock back, gather speed along the line, and either carry a little into the stop
    // and spring back as the thing struck is knocked along and shudders, or skid to a stop at the
    // board's edge. Starts at `begin`; returns when it has settled.
    private slam(
        key: string,
        delta: Point,
        motion: Motion,
        impact: {
            at: Point
            heading: Point
            across: Point
            struck: string | undefined
            strikes: boolean
        },
        passing: readonly Passing[],
        view: BoardView,
        timeline: Timeline,
        touched: Set<SVGElement>,
        begin: number
    ): number {
        const { piece, body } = this.nodesOf(key, touched)
        const h = { x: impact.heading.x, y: impact.heading.y * view.tilt }
        const { time, timeAt } = motion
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
        const hit = start + time
        if (motion.strikes) {
            timeline.to(piece, { x: delta.x, y: delta.y, duration: time, ease: 'power2.in' }, start)
        } else {
            // Gathering speed, then skidding to rest as evenly as it sped up: the skid starts as
            // fast as the run ends, so it takes its share of the time.
            const run = 1 - motion.skid
            timeline.to(
                piece,
                { x: delta.x * run, y: delta.y * run, duration: time * run, ease: 'power2.in' },
                start
            )
            timeline.to(
                piece,
                { x: delta.x, y: delta.y, duration: time * motion.skid, ease: 'power2.out' },
                start + time * run
            )
        }
        for (const { key: knocked, along, away } of passing) {
            const at = timeAt(along)
            const strength = 0.8 + 0.2 * at
            const when = start + time * at
            this.knock(knocked, away, strength, when, timeline, touched)
            // The slider rocks back from the blow.
            const back = { x: -away.x * KNOCK.recoil, y: -away.y * KNOCK.recoil }
            this.knock(key, back, strength, when, timeline, touched)
        }
        this.throw(start, time, timeAt, timeline, touched)
        if (!motion.strikes) {
            // Leaning on its way as it skids, and rocking back upright as it halts; not a king
            // rocking from a knock on the way, whose rocking turns him already.
            if (passing.length === 0) {
                const skidding = start + time * (1 - motion.skid)
                timeline.to(
                    body,
                    {
                        angle: h.x * SKID.lean,
                        duration: time * motion.skid * 0.4,
                        ease: 'power1.out'
                    },
                    skidding
                )
                timeline.to(body, { angle: 0, duration: 0.35, ease: 'elastic.out(1, 0.45)' }, hit)
            }
            return hit + 0.2
        }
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
        return hit + SLIDE.settle
    }

    // What a slide throws up on its way: spray off both sides of the piece's base wherever it runs
    // through water, more the faster it goes, and a burst on ahead where it stops in water; dust
    // kicked up from the ground behind it as it skids.
    private particlesOf(
        view: BoardView,
        key: string,
        from: Cell,
        to: Cell,
        motion: Motion,
        struck: Point,
        dustLayer: Particle['layer']
    ): Particle[] {
        const cells = view.geometry.cells
        const a = cells[from]
        const b = cells[to]
        const start = view.centre(from)
        const end = view.centre(to)
        const distance = this.cellsBetween(from, to)
        const heading = view.heading(from, to)
        const across = { x: -heading.y, y: heading.x }
        // A step on screen, in cells, along the board's plane.
        const step = (p: Point, u: number, v: number) => ({
            x: p.x + (heading.x * u + across.x * v) * CELL,
            y: p.y + (heading.y * u + across.y * v) * CELL * view.tilt
        })
        const baseAt = (along: number) => ({
            x: start.x + (end.x - start.x) * along,
            y: start.y + (end.y - start.y) * along
        })
        const wet = (along: number) => {
            const p = { x: a.x + (b.x - a.x) * along, y: a.y + (b.y - a.y) * along }
            let nearest = 0
            let best = Infinity
            cells.forEach((c, cell) => {
                const d = Math.hypot(c.x - p.x, c.y - p.y)
                if (d < best) {
                    best = d
                    nearest = cell
                }
            })
            return view.grounds[nearest] < 0
        }
        const particles: Particle[] = []
        const add = (
            kind: Particle['kind'],
            along: number,
            from: Point,
            to: Point,
            rise: number,
            flight: number,
            size: number
        ) => {
            const centre = baseAt(along)
            particles.push({
                key: `${kind}-${key}-${particles.length}`,
                kind,
                along,
                from,
                to,
                rise,
                flight,
                size,
                // Behind the piece if it flies farther off than the piece stands.
                layer:
                    kind === 'poof' || kind === 'grit'
                        ? dustLayer
                        : (from.y + to.y) / 2 < centre.y
                          ? 'behind'
                          : 'front'
            })
        }
        // Spray: drops thrown off round the front of the base wherever it runs through water,
        // scattered in where they leave it, which way and how far.
        const steps = Math.round(distance * SPRAY.perCell)
        for (let i = 0; i < steps; i++) {
            const along = Math.min(1, (i + BoardAnimator.random(i, 16)) / steps)
            const speed = motion.speedAt(along)
            if (!wet(along) || BoardAnimator.random(i, 1) > 0.2 + 0.8 * speed) continue
            // Round the front half of the base, either side, a little ahead.
            const round = (BoardAnimator.random(i, 17) - 0.5) * Math.PI * 1.1
            const side = Math.sin(round) >= 0 ? 1 : -1
            const origin = step(baseAt(along), Math.cos(round) * 0.24, Math.sin(round) * 0.28)
            const out = round + side * (0.2 + 0.7 * BoardAnimator.random(i, 3))
            const reach =
                SPRAY.reach * (0.3 + 0.7 * speed) * (0.25 + 0.75 * BoardAnimator.random(i, 2))
            add(
                'drop',
                along,
                origin,
                step(origin, Math.cos(out) * reach * 0.6, Math.sin(out) * reach),
                SPRAY.lift * (0.3 + 0.7 * speed) * (0.3 + 0.7 * BoardAnimator.random(i, 4)),
                SPRAY.flight * (0.55 + 0.45 * BoardAnimator.random(i, 5)),
                0.4 + 1.1 * BoardAnimator.random(i, 6) ** 2
            )
        }
        // Mist off the water round the base, thickest where it goes fastest.
        const mists = Math.round(distance * SPRAY.mist)
        for (let i = 0; i < mists; i++) {
            const along = (i + 0.5) / mists
            const speed = motion.speedAt(along)
            if (!wet(along)) continue
            const side = i % 2 === 0 ? 1 : -1
            const origin = step(baseAt(along), 0.05, side * 0.2)
            add(
                'mist',
                along,
                origin,
                step(origin, 0.1 * speed, side * 0.18 * (0.5 + speed)),
                4 + 6 * speed,
                0.4 + 0.2 * BoardAnimator.random(i, 15),
                0.6 + 0.7 * speed
            )
        }
        // A burst on ahead where it stops in water.
        if (wet(1)) {
            for (let i = 0; i < SPRAY.burst; i++) {
                const spread = ((BoardAnimator.random(i, 7) - 0.5) * 2.6 * Math.PI) / 2
                const reach = SPRAY.reach * (0.5 + 0.7 * BoardAnimator.random(i, 8))
                const origin = step(end, 0.2, (BoardAnimator.random(i, 9) - 0.5) * 0.4)
                add(
                    'drop',
                    1,
                    origin,
                    step(origin, Math.cos(spread) * reach, Math.sin(spread) * reach),
                    SPRAY.lift * (0.7 + 0.8 * BoardAnimator.random(i, 10)),
                    SPRAY.flight * (0.9 + 0.4 * BoardAnimator.random(i, 11)),
                    0.8 + 0.5 * BoardAnimator.random(i, 12)
                )
            }
            for (let i = 0; i < 3; i++) {
                const origin = step(end, 0.18, (i - 1) * 0.22)
                add('mist', 1, origin, step(origin, 0.2, (i - 1) * 0.2), 9, 0.55, 1.3)
            }
        }
        // Struck on dry ground: dust bursts out both ways along the ground across its line,
        // quick at first and slowing as it billows, the nearest the middle rising most.
        if (motion.strikes && !wet(1)) {
            for (let i = 0; i < POOF.puffs; i++) {
                const side = i % 2 === 0 ? 1 : -1
                const out = BoardAnimator.random(i, 20)
                const origin = step(
                    struck,
                    -0.04 * BoardAnimator.random(i, 21),
                    side * 0.06 * BoardAnimator.random(i, 22)
                )
                add(
                    'poof',
                    1,
                    origin,
                    step(
                        origin,
                        0.1 * (BoardAnimator.random(i, 23) - 0.6),
                        side * (0.12 + POOF.spread * out)
                    ),
                    2 + 6 * (1 - out),
                    0.45 + 0.3 * BoardAnimator.random(i, 24),
                    0.9 + 0.6 * (1 - out * 0.6)
                )
            }
            for (let i = 0; i < POOF.rising; i++) {
                const origin = step(struck, -0.03, 0)
                add('poof', 1, origin, step(origin, -0.04, 0), 9, 0.6, 1.3)
            }
            for (let i = 0; i < POOF.grit; i++) {
                const side = i % 2 === 0 ? 1 : -1
                const origin = step(struck, 0, side * 0.05 * BoardAnimator.random(i, 25))
                add(
                    'grit',
                    1,
                    origin,
                    step(
                        origin,
                        -0.15 * BoardAnimator.random(i, 26),
                        side * (0.18 + 0.35 * BoardAnimator.random(i, 27))
                    ),
                    4 + 7 * BoardAnimator.random(i, 28),
                    0.22 + 0.12 * BoardAnimator.random(i, 29),
                    0.5 + 0.5 * BoardAnimator.random(i, 30)
                )
            }
        }
        // Dust kicked up from under the base as it skids on dry ground, drifting back and out.
        if (!motion.strikes) {
            for (let i = 0; i < SPRAY.puffs; i++) {
                const along = 1 - motion.skid + (motion.skid * (i + 0.3)) / SPRAY.puffs
                if (wet(along)) continue
                const speed = motion.speedAt(along)
                const side = i % 2 === 0 ? 1 : -1
                const origin = step(baseAt(along), -0.05, side * 0.22 * BoardAnimator.random(i, 13))
                add(
                    'dust',
                    along,
                    origin,
                    step(origin, -0.18 * speed, side * (0.12 + 0.2 * speed)),
                    4 + 7 * speed,
                    0.55 + 0.3 * BoardAnimator.random(i, 14),
                    0.7 + 0.7 * speed
                )
            }
        }
        return particles
    }

    // Each drop arcs up and falls back where it lands; each puff swells and drifts as it thins.
    private throw(
        start: number,
        time: number,
        timeAt: (along: number) => number,
        timeline: Timeline,
        touched: Set<SVGElement>
    ) {
        for (const particle of this.particles) {
            const node = this.particleNodes.get(particle.key)
            if (node === undefined) continue
            const pose = poseOf(node)
            touched.add(node)
            this.tweened.add(node).add(pose)
            const when = start + time * timeAt(particle.along)
            const { from, to, rise, flight, size } = particle
            if (particle.kind === 'drop' || particle.kind === 'grit') {
                const half = flight / 2
                timeline.fromTo(
                    pose,
                    { x: from.x, scale: size },
                    {
                        x: to.x,
                        scale: size * 0.7,
                        duration: flight,
                        ease: 'none',
                        immediateRender: true
                    },
                    when
                )
                timeline.fromTo(
                    pose,
                    { y: from.y },
                    {
                        y: (from.y + to.y) / 2 - rise,
                        duration: half,
                        ease: 'power2.out',
                        immediateRender: true
                    },
                    when
                )
                timeline.to(pose, { y: to.y, duration: half, ease: 'power2.in' }, when + half)
                timeline.fromTo(
                    node,
                    { opacity: 0 },
                    { opacity: 0.9, duration: 0.02, immediateRender: true },
                    when
                )
                // Gone into the water, or into mist, before it lands.
                timeline.to(
                    node,
                    { opacity: 0, duration: flight * 0.45, ease: 'power1.in' },
                    when + flight * 0.5
                )
                continue
            }
            timeline.fromTo(
                pose,
                { x: from.x, y: from.y, scale: size * 0.4 },
                {
                    x: to.x,
                    y: to.y - rise,
                    scale: size,
                    duration: flight,
                    // A blow's dust bursts out and slows as it billows.
                    ease: particle.kind === 'poof' ? 'power4.out' : 'power2.out',
                    immediateRender: true
                },
                when
            )
            timeline.fromTo(
                node,
                { opacity: 0 },
                {
                    opacity:
                        particle.kind === 'poof'
                            ? POOF.opacity
                            : particle.kind === 'mist'
                              ? 0.75
                              : 0.85,
                    duration: 0.05,
                    immediateRender: true
                },
                when
            )
            timeline.to(
                node,
                { opacity: 0, duration: flight - 0.05, ease: 'power1.in' },
                when + 0.05
            )
        }
    }

    // The other king, if the sliding king's crest drives into his on the way from `run.from` to
    // `run.to`, meeting it while he is still ahead: not if they touch already and the slider draws
    // away, nor if the slider stops against him, which strikes him instead. Of two kings side by
    // side on a row, the one drawn in front, on the right, counts as nearer: sliding towards you,
    // the king behind catches him from behind, while he sliding towards you draws clear. Each crest is an ellipse in the board's plane round
    // its king's head, as broad and as long as his looks show it facing away and side on, turned
    // the way he faces.
    private crestsMeeting(
        view: BoardView,
        state: HydratedKingsValleyGameState,
        slider: PieceId,
        run: { key: string; from: Cell; to: Cell },
        struck: string | undefined
    ): Passing[] {
        if (view.flat) return []
        const board = state.board
        const side = board.sideOf(slider)
        const other = board.kingOf(side === Color.White ? Color.Black : Color.White)
        const key = pieceKey(other)
        if (key === struck) return []
        // On screen, flattened into the board's plane, in cell widths.
        const plane = (p: Point) => ({ x: p.x / CELL, y: p.y / (CELL * view.tilt) })
        const drawn = (p: Point) => view.depthAt({ x: p.x * CELL, y: p.y * CELL * view.tilt })
        const start = plane(view.centre(run.from))
        const end = plane(view.centre(run.to))
        const there = plane(view.centre(other.cell))
        const sliding = BoardAnimator.crestOf(view, side, headingOf(view, run.from, run.to))
        const standing = BoardAnimator.crestOf(
            view,
            board.sideOf(other.id),
            facingOf(view, board.sideOf(other.id), this.moves.get(other.id))
        )
        const way = { x: end.x - start.x, y: end.y - start.y }
        const length = Math.hypot(way.x, way.y)
        const u = { x: way.x / length, y: way.y / length }
        const steps = 48
        for (let step = 0; step <= steps; step++) {
            const t = step / steps
            const here = { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t }
            const off = { x: there.x - here.x, y: there.y - here.y }
            const nearer = drawn(there) > drawn(here) ? KNOCK.drawn : -KNOCK.drawn
            const along = off.x * u.x + off.y * u.y
            if (along + nearer * u.y <= 0) break
            if (!BoardAnimator.crestsOverlap(sliding, here, standing, there)) continue
            // Carried along the slider's way and pushed off his line, or straight on along it if
            // he stands on it.
            const beside = { x: off.x - along * u.x, y: off.y - along * u.y }
            const size = Math.hypot(beside.x, beside.y)
            const push = size > 0.05 ? { x: u.x + beside.x / size, y: u.y + beside.y / size } : u
            const total = Math.hypot(push.x, push.y)
            return [{ key, along: t, away: { x: push.x / total, y: push.y / total } }]
        }
        return []
    }

    // A king rocked on his base the way `away` points, a unit in the board's plane as the screen
    // shows it, then settling back. Across the screen he tips sideways, turned on the screen; towards
    // the eye or away he tips through his looks drawn so tipped, which the board shows for how far
    // he has gone. Only his tilt and his looks change, so a trapped king may struggle from side to
    // side meanwhile.
    private knock(
        key: string,
        away: Point,
        strength: number,
        at: number,
        timeline: Timeline,
        touched: Set<SVGElement>
    ) {
        if (!this.nodes.has(key)) return
        const { body } = this.nodesOf(key, touched)
        const tip = KNOCK.angle * strength
        BoardAnimator.rock(body, 'angle', away.x * tip, at, timeline)
        // The board shows the look drawn tipped nearest to the tween's angle, so the angle reaches it
        // only when that nearest look changes, not on every frame.
        const show = (degrees: number) => {
            const nearest = [0, ...KNOCK_TIPS].reduce((best, drawn) =>
                Math.abs(drawn - degrees) < Math.abs(best - degrees) ? drawn : best
            )
            if (nearest === (this.tipping.get(key) ?? 0)) return
            const tipping = new Map(this.tipping)
            if (nearest === 0) tipping.delete(key)
            else tipping.set(key, nearest)
            this.tipping = tipping
        }
        const tipping = {
            at: 0,
            get degrees() {
                return this.at
            },
            set degrees(degrees: number) {
                this.at = degrees
                show(degrees)
            }
        }
        this.tweened.add(tipping)
        BoardAnimator.rock(tipping, 'degrees', away.y * tip, at, timeline)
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

    // A number from 0 to 1 that looks random but is the same for the same `i` and `salt`.
    private static random(i: number, salt: number): number {
        const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
        return x - Math.floor(x)
    }

    // A knocked king's tilt, or tip towards the eye, out to `peak` and springing back to and fro.
    private static rock<Key extends string>(
        target: Record<Key, number>,
        key: Key,
        peak: number,
        at: number,
        timeline: Timeline
    ) {
        timeline.to(target, { [key]: peak, duration: KNOCK.out, ease: 'power2.out' }, at)
        timeline.to(
            target,
            { [key]: 0, duration: KNOCK.settle, ease: 'elastic.out(1, 0.35)' },
            at + KNOCK.out
        )
    }

    private static crestOf(view: BoardView, side: Side, heading: number): Crest {
        const looks = LOOK_SHEETS[lookSheetOf(view.shape, false)].looks
        const away = looks[pieceLook(side, 0, false, 90)]
        const sideOn = looks[pieceLook(side, 0, false, 0)]
        const radians = (heading * Math.PI) / 180
        return {
            across: (away.width / 2) * KNOCK.crest,
            along: (sideOn.width / 2) * KNOCK.crest,
            facing: { x: Math.cos(radians), y: -Math.sin(radians) }
        }
    }

    // Whether two crests' ellipses, centred on `a` and `b`, overlap: some point round either's edge
    // lies inside the other.
    private static crestsOverlap(first: Crest, a: Point, second: Crest, b: Point): boolean {
        return (
            BoardAnimator.edgeInside(first, a, second, b) ||
            BoardAnimator.edgeInside(second, b, first, a)
        )
    }

    private static edgeInside(edge: Crest, at: Point, inside: Crest, centre: Point): boolean {
        const f = edge.facing
        const g = inside.facing
        for (let k = 0; k < 32; k++) {
            const theta = (k * Math.PI) / 16
            const u = edge.along * Math.cos(theta)
            const v = edge.across * Math.sin(theta)
            const p = {
                x: at.x + f.x * u - f.y * v - centre.x,
                y: at.y + f.y * u + f.x * v - centre.y
            }
            const pu = (p.x * g.x + p.y * g.y) / inside.along
            const pv = (-p.x * g.y + p.y * g.x) / inside.across
            if (pu * pu + pv * pv < 1) return true
        }
        return false
    }

    // How a slide goes. Into something it gathers speed all the way, as the square of time, so it is
    // `along` of the way there at the square root of `along` of its time. At the board's edge it
    // skids its last stretch, slowing as evenly as it sped up.
    private static motionOf(strikes: boolean, distance: number): Motion {
        const base = Math.min(SLIDE.most, SLIDE.base + SLIDE.perCell * (distance - 1))
        if (strikes) {
            return {
                time: base,
                strikes,
                skid: 0,
                timeAt: (along) => Math.sqrt(along),
                speedAt: (along) => Math.sqrt(along)
            }
        }
        const skid = Math.min(SKID.share, SKID.cells / distance)
        const run = 1 - skid
        return {
            time: base * SKID.longer,
            strikes,
            skid,
            timeAt: (along) =>
                along <= run
                    ? run * Math.sqrt(along / run)
                    : run + skid * (1 - Math.sqrt(Math.max(0, 1 - (along - run) / skid))),
            speedAt: (along) =>
                along <= run
                    ? Math.sqrt(along / run)
                    : Math.sqrt(Math.max(0, 1 - (along - run) / skid))
        }
    }
}

// A king's crest in the board's plane: its half breadth across the way he faces and half length
// along it, and that way, a unit.
type Crest = { across: number; along: number; facing: Point }
