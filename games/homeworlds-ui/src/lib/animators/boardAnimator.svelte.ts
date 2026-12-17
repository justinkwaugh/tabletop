import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import {
    visualClientRect,
    type AnimationContext,
    type TransitionKind,
    type TransitionStep
} from '@tabletop/frontend-components'
import type { GameAction, Point } from '@tabletop/common'
import {
    isBuild,
    isCapture,
    isCatastrophe,
    isDiscover,
    PyramidColor,
    isMove,
    isSacrifice,
    isTrade,
    type HydratedHomeworldsGameState,
    type StarSystem
} from '@tabletop/homeworlds'
import type { HomeworldsGameSession, MoveInterrupter } from '$lib/model/session.svelte.js'
import {
    type TokenPresence,
    drawHolder,
    tokenHolder,
    winnerHolder
} from '$lib/model/turnToken.svelte.js'
import { tableLayout, type BankWay, type TableLayout } from '$lib/board/layout.js'
import { drawnPieces, type DrawnPiece, liftOf, samePose } from '$lib/board/pieces.js'
import {
    bothMaps,
    drawnByPlace,
    labelSpot,
    mapGrows,
    placeOf,
    ringPoints,
    systemById,
    systemsOf,
    tradesSwapped
} from '$lib/board/stage.js'
import { PYRAMID_BASE } from '$lib/board/pyramid.js'
import { PLASTIC_INK } from '$lib/board/ink.js'
import { onTable, type BoardView } from '$lib/board/view.js'
import { lanePath, lanesOf } from '$lib/board/lanes.js'
import { paintPyramid } from './paintPyramid.js'
import { setPose } from './svgPose.js'
import { TEMPO } from './tempo.js'
import {
    BLAST,
    HOP,
    progress,
    settling,
    softly,
    type Follow,
    type Follower,
    type Spots,
    type Timeline
} from './motion.js'
import { ImplosionEffect, SACRIFICE } from './effects/implosion.svelte.js'
import { LaserNetEffect, NET } from './effects/laserNet.svelte.js'
import { NovaEffect } from './effects/nova.svelte.js'
import { TradeEffect } from './effects/trade.svelte.js'
import { TrailEffect } from './effects/trail.svelte.js'
import { WireframeEffect } from './effects/wireframe.svelte.js'

// A page load, a sync with the server or a switch of view shows the table as it is, unmoved.
const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

// A move plays in turn: the map first makes room for what arrives, a new system's ring opening,
// then the pieces move, each kind after the one it waits on, then the map closes up behind them.
const ROOM = 0.28 * TEMPO
const SETTLE = 0.28 * TEMPO
// Room is made, and the map closes up, as a wave: what stands by the system that grows or empties
// moves first and the rest follow outward, a little later the farther they are, as water runs in
// from a spring. Pieces of a kind that move together set off one after another.
const WAVE = { perUnit: (0.16 / 500) * TEMPO, most: 0.16 * TEMPO }
const STAGGER = { each: 0.07 * TEMPO, most: 0.21 * TEMPO }
// How fast every piece flies, against the rest of the motion at the same TEMPO: one speed for
// every flight, so a flight twice as long takes twice the time, and above 1 every piece flies that
// much faster while the map makes room and closes up as before.
const FLIGHT_SPEED = 1
// A piece that changes place flies over the table at one speed, `perUnit` seconds a unit (750
// units a second before TEMPO), on an arc as high as a share of the distance, lifting off and
// setting down softly, and lands with a small hop and a ripple on the table. The ripple lasts no
// longer than the hop: it is the last thing in build, trade and capture.
const FLIGHT = {
    perUnit: TEMPO / 750,
    arc: 0.3,
    highest: 110,
    lowest: 26
}
const RIPPLE = { duration: HOP.duration, grow: 1.9, opacity: 0.5 }
// A piece comes down into the board's order, far pieces first, this far through its flight, so
// what stands nearer covers it as it settles rather than once the whole move is over.
const DOWN_AMONG = 0.85
// A piece changing pose turns smoothly through the middle of its flight, from `from` to `to` of
// the way: a ship stands up as a star, a star lies down as a ship, a captured ship turns round.
const TURN = { from: 0.2, to: 0.8 }
// The next kind of piece sets off as the last one touches down.
const CUE = 0.92
// In a trade the new ship sets off from the Bank this far through the old ship's flight to it.
const TRADE_CUE = 0.25
// A ship discovering a new star sets off halfway through the star's flight, landing just after it.
const STAR_CUE = 0.5
// Pieces set off once the map is halfway through making room for them.
const ROOM_CUE = 0.5
// A ship built sets off from the Bank as room is made for it, a star discovered or a homeworld's
// first star as its ring opens, and a ship captured as its old side closes up: each flight
// outlasts the room.
const AT_ONCE_ROOM_CUE = 0
// The map closes up from halfway through the last flight.
const SETTLE_CUE = 0.5
// A step without an action plays everything at once within QUICK.
const QUICK = 0.18 * TEMPO
const QUICK_ARC = 12
// The motion waits for the board to draw what it moves, but never longer than this.
const DRAW_WAIT = 0.01
// The turn token scales between this share of its size and its own as it passes.
const TOKEN = { pass: 0.22 * TEMPO, least: 0.6 }
// The winner token is set down in the turn token's place once it has gone: from this much larger
// than its own size, slightly turned, onto the card.
const WINNER = { set: 0.34 * TEMPO, from: 1.45, turn: -24 }
// A ring that opens or closes grows from, or shrinks to, this share of its size.
const RING_SEED = 0.35
const LANDING_INK = '#d8deff'

type Step = TransitionStep<HydratedHomeworldsGameState, AnimationContext>
// The table at one end of a step: its systems, the Bank, who holds the turn token, and who the
// winner or draw token once the game is over.
type Table = {
    systems: readonly StarSystem[]
    bank: readonly number[]
    token?: readonly string[]
    winner?: readonly string[]
    drawn?: readonly string[]
}
// A token changing cards over a step: the cards holding it at each end, those it leaves and those
// it comes to.
type TokenChange = {
    presence: TokenPresence
    to: readonly string[]
    held: readonly string[]
    out: readonly string[]
    into: readonly string[]
}

function tokenChange(
    presence: TokenPresence,
    from: readonly string[] = [],
    to: readonly string[] = []
): TokenChange | undefined {
    const out = from.filter((id) => !to.includes(id))
    const into = to.filter((id) => !from.includes(id))
    if (out.length === 0 && into.length === 0) return undefined
    return { presence, to, held: [...from, ...into], out, into }
}
// A step from one table to another, a game state's or a homeworld pick's.
type TableStep = {
    from: Table
    to: Table
    // Starts from the table as the board shows it, with the homeworld being built, rather than
    // from `from`'s own drawing; `from` still gives who held the token.
    asShown: boolean
    action: GameAction | undefined
    // Straight to the end, as a step without an action; otherwise each piece flies.
    quick: boolean
    // A homeworld pick, played while the choices stand.
    pick: boolean
    // Puts the step's timeline in motion, `wait` being how long its start took to draw, and lands
    // the step once its motion is over.
    start(timeline: Timeline, wait: number): void
    end(timeline: Timeline, land: () => void): void
}
type Parts = { body?: SVGGElement; shadow?: SVGElement }
// A system's ring and name, and what rides with it as it moves: its catastrophe badges.
type SystemParts = { ring?: SVGPolygonElement; label?: SVGTextElement; riders?: Set<SVGGElement> }
type Keys = { at: number; outline: readonly Point[]; shown: number }
type LaneKeys = { points: readonly Point[]; shown: number }
// A value at the start of a move, once room is made, and at its end.
type Three<T> = readonly [T, T, T]
type Four<T> = readonly [T, T, T, T]

// The order kinds of piece move in: a new star first, so a ship has somewhere to go; then ships
// between systems; then what goes back to the Bank, before what the Bank hands out, so a trade
// gives up its ship before taking the new one; last the stars of a system left empty.
const STAR_IN = 0
const SHIP_MOVE = 1
const TO_BANK = 2
const FROM_BANK = 3
const ABANDONED = 4
const KINDS = [STAR_IN, SHIP_MOVE, TO_BANK, FROM_BANK, ABANDONED]

export type Ripple = { id: number; x: number; y: number; ink: string }

// A move the player taps is acknowledged while the map makes room: the ship rises off the table,
// ready to fly, and the ring it is bound for lights up in the mark's colour as it grows, then
// settles back. The ship's flight carries on from where it hovers.
const ACK = { pulse: 0.3 * TEMPO, hover: 16, rise: 0.2 * TEMPO }
// The pieces a catastrophe destroys tremble harder and harder, side to side, until it goes off.
const TREMBLE = { amplitude: 2.6, shakes: 7 }

// A capture is drawn in red, the colour that captures.
const CAPTURE_INK = PLASTIC_INK[PyramidColor.Red]
const TRADE_INK = PLASTIC_INK[PyramidColor.Blue]
const BUILD_INK = PLASTIC_INK[PyramidColor.Green]
const TRAVEL_INK = PLASTIC_INK[PyramidColor.Yellow]

export class BoardAnimator implements MoveInterrupter {
    // What the board draws. A move first draws every piece and ring where it stood, then moves
    // each to where it lands; the state's own drawing takes over once the state is shown.
    layout: TableLayout = $derived.by(() => this.session.layout)
    pieces: ReadonlyMap<number, DrawnPiece> = $derived.by(() =>
        drawnPieces(this.session.layout, this.session.shownBank)
    )
    // Pieces in the air, drawn over everything they cross.
    flying: ReadonlySet<number> = $derived.by(() => {
        void this.session.gameState
        return new Set<number>()
    })
    // Pieces come down from flight where they land, drawn in order by that spot until the move
    // is over.
    landed: ReadonlyMap<number, DrawnPiece> = $state(new Map())
    // Pieces moving over within their systems as room is made, at their spots in that room, the
    // room a piece come down from flight lands in.
    private aside: ReadonlyMap<number, DrawnPiece> = new Map()
    // Whether a move is playing: the counts on stacks in systems step aside until it lands.
    moving = $state(false)
    // Whether a homeworld pick is flying: the choice marks wait for the table to settle.
    picking = $state(false)
    // Whether any step or pick is playing, quick or not: the last turn's marks wait for it to land.
    playing = $state(false)
    // The pieces in flight still to lift off the Bank, and those landed in it, while a move plays:
    // the Bank's counts change only as a piece leaves or reaches its tower.
    leavingBank: ReadonlySet<number> = $state(new Set())
    reachedBank: ReadonlySet<number> = $state(new Set())
    // The ripples a move's landings leave on the table.
    ripples: readonly Ripple[] = $state([])
    // Each action's effect in its colour (effects/).
    readonly capture = new LaserNetEffect()
    readonly wireframe = new WireframeEffect()
    readonly trade = new TradeEffect()
    readonly trail = new TrailEffect()
    readonly nova = new NovaEffect()
    readonly implosion = new ImplosionEffect()

    private readonly parts = new Map<number, Parts>()
    // While a move plays, how to draw each piece it moves, for a piece drawn anew as it comes down
    // from flight, and the nodes to put back at rest when it is over.
    private readonly rewrites = new Map<number, () => void>()
    private touched: SVGElement[] | undefined
    private readonly systemParts = new Map<number, SystemParts>()
    private readonly countNodes = new Map<number, SVGGElement>()
    private readonly rippleNodes = new Map<number, SVGEllipseElement>()
    private readonly laneNodes = new Map<string, SVGGElement>()
    // The Bank's board and its counts, which move with it.
    private readonly bankNodes = new Set<SVGGElement>()
    // Everything on the board, held where it stood on screen when a move frames the board anew,
    // then eased into the new framing as room is made.
    private cameraNode: SVGGElement | undefined
    // Watches the view that holds the board while a move reframes it.
    private reframeWatch: MutationObserver | undefined
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private landMove: (() => void) | undefined
    private timeline: Timeline | undefined
    // How many steps and picks have begun playing.
    private plays = 0
    // The state of a presentation a switch of view left behind.
    private abandoned: HydratedHomeworldsGameState | undefined

    constructor(private readonly session: HomeworldsGameSession) {}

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

    part(piece: number, kind: keyof Parts): Attachment<SVGGElement | SVGElement> {
        return (node) => {
            const own = this.parts.get(piece) ?? {}
            if (kind === 'body' && node instanceof SVGGElement) own.body = node
            if (kind === 'shadow') own.shadow = node
            this.parts.set(piece, own)
            const rewrite = this.rewrites.get(piece)
            if (rewrite) {
                this.touched?.push(node)
                rewrite()
            }
            return () => {
                const current = this.parts.get(piece)
                if (current?.[kind] !== node) return
                delete current[kind]
                if (current.body === undefined && current.shadow === undefined) {
                    this.parts.delete(piece)
                }
            }
        }
    }

    system(id: number, kind: keyof SystemParts): Attachment<SVGPolygonElement | SVGTextElement> {
        return (node) => {
            const own = this.systemParts.get(id) ?? {}
            if (kind === 'ring' && node instanceof SVGPolygonElement) own.ring = node
            if (kind === 'label' && node instanceof SVGTextElement) own.label = node
            this.systemParts.set(id, own)
            return () => {
                const current = this.systemParts.get(id)
                if (current?.[kind] !== node) return
                delete current[kind]
                if (!current.ring && !current.label && !current.riders) {
                    this.systemParts.delete(id)
                }
            }
        }
    }

    // A catastrophe badge, which rides with its system's ring as a step moves it.
    rider(id: number): Attachment<SVGGElement> {
        return (node) => {
            const own = this.systemParts.get(id) ?? {}
            own.riders = (own.riders ?? new Set()).add(node)
            this.systemParts.set(id, own)
            return () => {
                const current = this.systemParts.get(id)
                current?.riders?.delete(node)
                if (current?.riders?.size === 0) delete current.riders
                if (current && !current.ring && !current.label && !current.riders) {
                    this.systemParts.delete(id)
                }
            }
        }
    }

    // A stack's count, seen from above, which moves with the star `lead` of its stack.
    stackCount(lead: number): Attachment<SVGGElement> {
        return (node) => {
            this.countNodes.set(lead, node)
            return () => {
                if (this.countNodes.get(lead) === node) this.countNodes.delete(lead)
            }
        }
    }

    readonly bank: Attachment<SVGGElement> = (node) => {
        this.bankNodes.add(node)
        return () => {
            this.bankNodes.delete(node)
        }
    }

    readonly camera: Attachment<SVGGElement> = (node) => {
        this.cameraNode = node
        return () => {
            if (this.cameraNode === node) this.cameraNode = undefined
        }
    }

    lane(key: string): Attachment<SVGGElement> {
        return (node) => {
            this.laneNodes.set(key, node)
            return () => {
                if (this.laneNodes.get(key) === node) this.laneNodes.delete(key)
            }
        }
    }

    ripple(id: number): Attachment<SVGEllipseElement> {
        return (node) => {
            this.rippleNodes.set(id, node)
            return () => {
                if (this.rippleNodes.get(id) === node) this.rippleNodes.delete(id)
            }
        }
    }

    // How the board's drawing maps to the screen: its scale and where its origin lies. Older WebKit
    // leaves the shared view's zoom out of getScreenCTM, as out of rects; visualClientRect puts it
    // back in a rect, so the zoom left out is read from the HTML box round the board, cheaper to
    // measure than the board's own drawing (docs/phone-rendering.md, Measuring under zoom).
    private shownAt(
        svg: SVGSVGElement | null | undefined
    ): { a: number; d: number; e: number; f: number } | undefined {
        const m = svg?.getScreenCTM()
        if (!svg || !m) return undefined
        let box = svg.parentElement
        while (box && getComputedStyle(box).display === 'contents') box = box.parentElement
        const drawn = box?.getBoundingClientRect().width ?? 0
        const omitted = box && drawn > 0 ? visualClientRect(box).width / drawn : 1
        return { a: m.a * omitted, d: m.d * omitted, e: m.e * omitted, f: m.f * omitted }
    }

    private stop(): boolean {
        const land = this.landMove
        if (land === undefined) return false
        this.timeline?.kill()
        land()
        return true
    }

    // Where a still piece stands in the board's order. Once a piece has come down from flight it
    // is ordered at its spot in the room made for the move, so the pieces that moved over for it
    // are reckoned there too, not where they stood before; a homeworld's star would otherwise
    // cover the ship landing in front of it.
    orderedAt(drawn: DrawnPiece): DrawnPiece {
        const landed = this.landed.get(drawn.piece)
        if (landed !== undefined || this.landed.size === 0) return landed ?? drawn
        return this.aside.get(drawn.piece) ?? drawn
    }

    private async onGameStateChange(step: Step) {
        try {
            await this.present(step)
        } catch (error) {
            // Stop the timeline too, so no tween already added moves a piece after it lands.
            this.stop()
            throw error
        }
    }

    private async present({ kind, to, from, action, animationContext }: Step) {
        // A homeworld pick still in flight lands first: the state shown takes over from it.
        this.stop()
        // A player who asks for reduced motion sees each state at rest, as on a page load.
        if (from === undefined || !ANIMATED_KINDS.has(kind) || prefersReducedMotion.current) return
        const presenting = this.session.presentingState
        if (presenting !== undefined && presenting === this.abandoned) return
        this.abandoned = undefined
        const table = (state: HydratedHomeworldsGameState): Table => ({
            systems: state.starMap.systems,
            bank: state.starMap.bank(),
            token: tokenHolder(state),
            winner: winnerHolder(state),
            drawn: drawHolder(state)
        })
        await this.play({
            from: table(from),
            to: table(to),
            // Your own move starts from the table as you saw it, with any homeworld you built.
            asShown: kind === 'own-action',
            action,
            quick: action === undefined,
            pick: false,
            start: (timeline, wait) => animationContext.actionTimeline.add(timeline, wait),
            end: (_timeline, land) => animationContext.afterAnimations(land)
        })
    }

    // A piece of the homeworld being built flies from the Bank to its home as the player picks
    // it, and back as Undo takes it back. A pick is the player's own choice, not a state shown, so
    // its timeline is its own: the next pick or state shown lands it at once.
    picked(before: { systems: readonly StarSystem[]; bank: readonly number[] }) {
        this.stop()
        if (prefersReducedMotion.current) return
        void this.play({
            from: before,
            to: { systems: this.session.shownSystems, bank: this.session.shownBank },
            asShown: false,
            action: undefined,
            quick: false,
            pick: true,
            start: () => {},
            end: (timeline, land) => timeline.eventCallback('onComplete', land)
        })
    }

    private async play({ from, to, asShown, action, quick, pick, start, end }: TableStep) {
        // A later step or pick made while this one's start was being drawn takes over from it.
        const run = ++this.plays
        const view = this.session.view
        const seats = { nearId: this.session.nearId, farId: this.session.farId }
        const wide = this.session.wideMap
        const box = this.session.boardBox
        const lay = (systems: readonly StarSystem[], bankWay?: BankWay) =>
            tableLayout(systems, seats, view, wide, box, bankWay)

        const own = asShown
        const startLayout = own ? this.layout : lay(from.systems)
        const before = own ? this.pieces : drawnPieces(startLayout, from.bank)
        const fromSystems = own ? systemsOf(startLayout) : from.systems
        const fromBank = [...before.values()]
            .filter((drawn) => drawn.role === 'bank')
            .map((drawn) => drawn.piece)
        const toSystems = to.systems
        const toBank = to.bank
        const endLayout = lay(toSystems)
        const after = drawnPieces(endLayout, toBank)

        // The table with room for both: every system of either map, holding what it holds in
        // either. A step without an action skips it and goes straight to the end. The Bank
        // stands on its way from where it was to where it ends.
        const wayOver = (room: readonly StarSystem[]): BankWay => ({
            from: { x: startLayout.bank.x, y: startLayout.bank.y },
            to: { x: endLayout.bank.x, y: endLayout.bank.y },
            early: mapGrows(fromSystems, room)
        })
        const roomBank = [...new Set([...fromBank, ...toBank])]
        const bothSystems = bothMaps(fromSystems, toSystems)
        let roomLayout = quick ? endLayout : lay(bothSystems, wayOver(bothSystems))
        let inRoom = drawnByPlace(roomLayout, quick ? toBank : roomBank)
        // A ship traded at the Bank lands where the one it is traded for stood, which is gone by
        // then, so the system needs no room for it; unless the trade shifts the system's other
        // pieces, which would then run into the ship still to leave.
        const swapped = quick ? bothSystems : tradesSwapped(fromSystems, toSystems, bothSystems)
        if (swapped.some((system, index) => system !== bothSystems[index])) {
            const swappedLayout = lay(swapped, wayOver(swapped))
            const inSwapped = drawnByPlace(swappedLayout, roomBank)
            const staysPut = [...before.values()].every((start) => {
                const place = placeOf(fromSystems, start.piece)
                if (place !== placeOf(toSystems, start.piece)) return true
                const room = inSwapped.get(`${place} ${start.piece}`)
                return room !== undefined && this.resting(start, room)
            })
            if (staysPut) {
                roomLayout = swappedLayout
                inRoom = inSwapped
            }
        }

        const tracks: {
            piece: number
            spots: Spots
            kind: number | undefined
        }[] = []
        for (const landing of after.values()) {
            const start = before.get(landing.piece)
            if (start === undefined) continue
            const leaves = placeOf(fromSystems, landing.piece)
            const goes = placeOf(toSystems, landing.piece)
            const moves = leaves !== goes || this.turns(start, landing)
            const roomFrom = quick ? undefined : inRoom.get(`${leaves} ${landing.piece}`)
            const roomTo = quick ? undefined : inRoom.get(`${goes} ${landing.piece}`)
            const spots: Spots = quick
                ? [start, moves ? start : landing, landing, landing]
                : [start, roomFrom ?? start, roomTo ?? landing, landing]
            if (!moves && spots.every((spot) => this.resting(spot, start))) continue
            tracks.push({
                piece: landing.piece,
                spots,
                kind: moves ? this.kindOf(leaves, goes, isCatastrophe(action)) : undefined
            })
        }

        // The rings drawn: every system the move starts with, and those it opens.
        const opening = roomLayout.systems.filter(
            (system) => systemById(startLayout, system.id) === undefined
        )
        const stage: TableLayout = {
            ...startLayout,
            frame: this.heldFrame(this.layout.frame, endLayout.frame, box),
            systems: [...startLayout.systems, ...opening]
        }
        const rings = stage.systems.map((system) => {
            const start = systemById(startLayout, system.id)
            const room = systemById(roomLayout, system.id)
            const end = systemById(endLayout, system.id)
            const first = start?.outline ?? this.seed(room!.outline)
            const middle = room?.outline ?? this.seed(first)
            const keys: Three<Keys> = [
                { at: 0, outline: first, shown: start ? 1 : 0 },
                { at: 1, outline: middle, shown: room ? 1 : 0 },
                { at: 2, outline: end?.outline ?? this.seed(middle), shown: end ? 1 : 0 }
            ]
            return { id: system.id, keys }
        })
        const bankAt = this.mapThree([startLayout, roomLayout, endLayout], (layout) =>
            onTable(view, layout.bank.x, layout.bank.y)
        )

        const blastAt = isCatastrophe(action) ? systemById(startLayout, action.systemId) : undefined
        // A ship captured, and the ship it is captured with: the one the player chose, else the
        // captor's largest ship beside it.
        const seized =
            !quick && isCapture(action)
                ? tracks.find((track) => track.piece === action.ship)
                : undefined
        const captors =
            seized && isCapture(action)
                ? [...before.values()]
                      .filter(
                          (drawn) =>
                              drawn.role === 'ship' &&
                              drawn.systemId === seized.spots[0].systemId &&
                              drawn.ownerId === action.playerId &&
                              drawn.piece !== action.ship
                      )
                      .sort((a, b) => PYRAMID_BASE[b.size] - PYRAMID_BASE[a.size])
                : []
        const chosen = this.session.capturedBy
        const seizer =
            (own && isCapture(action) && chosen?.target === action.ship
                ? captors.find((drawn) => drawn.piece === chosen.ship)
                : undefined) ?? captors[0]
        // A ship caught in the net waits for the pull before room is made, so the map makes way as
        // it is swung over.
        const roomAt = seized ? NET.lead : 0
        // A ship that moves or discovers.
        const travels = !quick && (isMove(action) || isDiscover(action))
        const traveller =
            !quick && (isMove(action) || isDiscover(action))
                ? tracks.find((track) => track.piece === action.ship)
                : undefined
        // A ship built.
        const built =
            !quick && isBuild(action) ? tracks.find((track) => track.kind === FROM_BANK) : undefined
        // A trade's ship sent back and the one taken in its place.
        const traded =
            !quick && isTrade(action)
                ? {
                      out: tracks.find((track) => track.kind === TO_BANK),
                      in: tracks.find((track) => track.kind === FROM_BANK)
                  }
                : undefined
        // A ship sacrificed.
        const given =
            !quick && isSacrifice(action)
                ? tracks.find((track) => track.piece === action.ship)
                : undefined
        const ripples: Ripple[] = []
        if (!quick) {
            for (const track of tracks) {
                const goes = track.spots[2]
                if (track.kind === undefined || goes.role === 'bank') continue
                const seen = onTable(view, goes.x, goes.y)
                const ink =
                    track === seized
                        ? CAPTURE_INK
                        : track === built
                          ? BUILD_INK
                          : track === traded?.in
                            ? TRADE_INK
                            : travels && (track === traveller || track.kind === STAR_IN)
                              ? TRAVEL_INK
                              : LANDING_INK
                ripples.push({ id: track.piece, ...seen, ink })
            }

            if (traveller) {
                const lifts = onTable(view, traveller.spots[1].x, traveller.spots[1].y)
                ripples.push({ id: -3, ...lifts, ink: TRAVEL_INK })
            }
            if (blastAt && isCatastrophe(action)) {
                const seen = onTable(view, blastAt.x, blastAt.y)
                ripples.push({ id: -1, ...seen, ink: PLASTIC_INK[action.color] })
                ripples.push({ id: -2, ...seen, ink: PLASTIC_INK[action.color] })
            }
        }
        // Where the board stood on screen before the move frames it anew.
        const reframes = !this.sameFrame(this.layout.frame, stage.frame)
        const shownBefore = reframes ? this.shownAt(this.cameraNode?.ownerSVGElement) : undefined
        this.layout = stage
        this.pieces = before
        this.leavingBank = new Set(
            tracks
                .filter((track) => track.kind !== undefined && track.spots[0].role === 'bank')
                .map((track) => track.piece)
        )
        this.reachedBank = new Set()
        this.flying = new Set(
            tracks.filter((track) => track.kind !== undefined).map((track) => track.piece)
        )
        this.landed = new Map()
        this.aside = new Map(
            tracks
                .filter((track) => track.kind === undefined)
                .map((track) => [track.piece, track.spots[2]])
        )
        this.moving = !quick
        this.picking = pick
        this.playing = true
        this.ripples = ripples
        this.capture.beam = seizer !== undefined
        this.capture.net = seized !== undefined
        this.trail.drawn = traveller !== undefined
        this.wireframe.drawn = built !== undefined
        this.trade.drawn = traded?.in !== undefined && traded.out !== undefined
        if (given) this.implosion.show(given.spots[0].color)
        if (!quick && blastAt && isCatastrophe(action)) this.nova.show(action.color)
        // The turn token passes from card to card: both hold it while the step plays. The winner or
        // draw token is put in at the game's end, and taken out again stepping back from it.
        const turnPass = tokenChange(this.session.turnToken, from.token, to.token)
        const endings = [
            tokenChange(this.session.winnerToken, from.winner, to.winner),
            tokenChange(this.session.drawToken, from.drawn, to.drawn)
        ].filter((change) => change !== undefined)
        const tokenChanges = turnPass === undefined ? endings : [turnPass, ...endings]
        for (const change of tokenChanges) change.presence.held = change.held
        const tokenNodes: HTMLElement[] = []
        const drawing = performance.now()
        await tick()
        if (run !== this.plays) return
        // The board as it now stands on screen is read afresh each frame, so the shared view
        // fitting the new frame whenever it does leaves it held.
        const camera = this.cameraNode
        const reframe = { u: 0 }
        const writeCamera = () => {
            const shown = this.shownAt(camera?.ownerSVGElement)
            if (!camera || !shown || !shownBefore) return
            const toward = (from: number, to: number) => from + (to - from) * reframe.u
            setPose(camera, {
                x: (toward(shownBefore.e, shown.e) - shown.e) / shown.a,
                y: (toward(shownBefore.f, shown.f) - shown.f) / shown.d,
                scale: toward(shownBefore.a, shown.a) / shown.a
            })
        }
        writeCamera()
        // The shared view applies its fit as a style on an element round the board; this runs
        // before the frame it changes is drawn, so the board never shows framed anew too soon.
        const svg = camera?.ownerSVGElement
        if (shownBefore && svg) {
            this.reframeWatch = new MutationObserver(writeCamera)
            for (let node = svg.parentElement; node; node = node.parentElement) {
                this.reframeWatch.observe(node, { attributes: true, attributeFilter: ['style'] })
            }
        }

        // The context's timelines run from the moment it is made, just before this listener.
        const timeline = gsap.timeline()
        const wait = Math.min(DRAW_WAIT, (performance.now() - drawing) / 1000)
        start(timeline, wait)
        this.timeline = timeline
        const touchedPieces: SVGElement[] = []
        this.touched = touchedPieces
        this.rewrites.clear()
        const touchedSystems: SVGElement[] = []
        const touchedLanes: SVGGElement[] = []
        // Nodes given a passing inline style: the ring a tapped move is bound for.
        const styled: SVGElement[] = []

        const land = () => {
            this.landMove = undefined
            this.timeline = undefined
            for (const node of touchedPieces) {
                setPose(node, { x: 0, y: 0, scale: 1 })
                node.style.removeProperty('opacity')
            }
            // The rings and names as the board draws them at rest, so none keeps a tweened shape.
            for (const system of endLayout.systems) {
                const parts = this.systemParts.get(system.id)
                parts?.ring?.setAttribute('points', ringPoints(view, system.outline))
                const spot = labelSpot(view, system.outline)
                parts?.label?.setAttribute('x', String(spot.x))
                parts?.label?.setAttribute('y', String(spot.y))
            }
            for (const node of touchedSystems) node.removeAttribute('opacity')
            // The lanes as the board draws them at rest.
            const restingLanes = new Map(lanesOf(endLayout).map((lane) => [lane.key, lane]))
            for (const node of touchedLanes) {
                for (const part of node.children) part.removeAttribute('opacity')
                const key = [...this.laneNodes].find(([, lane]) => lane === node)?.[0]
                const lane = key === undefined ? undefined : restingLanes.get(key)
                if (lane) this.writeLane(view, node, lane.points)
            }
            for (const node of styled) node.removeAttribute('style')
            for (const node of this.bankNodes) node.removeAttribute('transform')
            this.reframeWatch?.disconnect()
            this.reframeWatch = undefined
            if (this.cameraNode) setPose(this.cameraNode, { x: 0, y: 0, scale: 1 })
            this.layout = endLayout
            this.pieces = after
            this.flying = new Set()
            this.landed = new Map()
            this.aside = new Map()
            this.rewrites.clear()
            this.touched = undefined
            this.leavingBank = new Set()
            this.reachedBank = new Set()
            this.moving = false
            this.picking = false
            this.playing = false
            this.ripples = []
            this.capture.beam = false
            this.capture.net = false
            this.trail.drawn = false
            this.wireframe.drawn = false
            this.trade.drawn = false
            this.implosion.drawn = false
            this.nova.drawn = false
            if (tokenNodes.length > 0) gsap.set(tokenNodes, { clearProps: 'transform,opacity' })
            for (const change of tokenChanges) change.presence.held = change.to
        }
        this.landMove = land

        // When each phase starts and how long it takes.
        const roomFor = quick
            ? QUICK
            : this.differs(tracks, 0, 1) || opening.length > 0 || this.moved(bankAt[0], bankAt[1])
              ? ROOM
              : 0
        // Where each wave starts: the systems pieces arrive in, then those they leave.
        const centreIn = (layout: TableLayout, id: number | undefined) => {
            const system = id === undefined ? undefined : systemById(layout, id)
            return system ? onTable(view, system.x, system.y) : undefined
        }
        const movers = tracks.filter((track) => track.kind !== undefined)
        const arrivals = [
            ...movers.map((track) => centreIn(roomLayout, track.spots[2].systemId)),
            ...opening.map((system) => centreIn(roomLayout, system.id))
        ].filter((point) => point !== undefined)
        const departures = movers
            .map((track) => centreIn(roomLayout, track.spots[1].systemId))
            .filter((point) => point !== undefined)
        const wave = (causes: readonly Point[], at: Point) =>
            quick || causes.length === 0
                ? 0
                : Math.min(
                      WAVE.most,
                      Math.min(
                          ...causes.map((cause) => Math.hypot(cause.x - at.x, cause.y - at.y))
                      ) * WAVE.perUnit
                  )
        // The flights wait for the farthest thing to have made room.
        const ringCentre = (ring: readonly Point[]) => {
            const sum = ring.reduce(
                (total, point) => ({ x: total.x + point.x, y: total.y + point.y }),
                {
                    x: 0,
                    y: 0
                }
            )
            return onTable(view, sum.x / ring.length, sum.y / ring.length)
        }
        const latest = Math.max(
            0,
            ...tracks.map((track) =>
                wave(arrivals, onTable(view, track.spots[0].x, track.spots[0].y))
            ),
            ...rings.map(({ keys }) => wave(arrivals, ringCentre(keys[1].outline))),
            wave(arrivals, ringCentre(roomLayout.bank.outline))
        )
        const room = roomFor > 0 ? roomFor + latest : 0
        const flights = new Map<number, { start: number; duration: number; arc: number }>()
        const present = KINDS.filter((kindOfPiece) =>
            tracks.some((track) => track.kind === kindOfPiece)
        )
        const captured = tracks.some(
            ({ spots, kind }) => kind === SHIP_MOVE && spots[0].systemId === spots[3].systemId
        )
        const roomCue =
            present[0] === FROM_BANK || present[0] === STAR_IN || captured
                ? AT_ONCE_ROOM_CUE
                : ROOM_CUE
        let cursor = room > 0 ? latest + roomFor * roomCue : 0
        for (const kindOfPiece of quick ? [] : present) {
            // The longest flight leaves first, so pieces sent off together land close together.
            const group = tracks
                .filter((track) => track.kind === kindOfPiece)
                .map((track) => {
                    const flight = this.flightOf(view, track.spots[1], track.spots[2])
                    return {
                        track,
                        flight:
                            track === seized
                                ? {
                                      duration: flight.duration * NET.pull,
                                      arc: flight.arc * NET.tow
                                  }
                                : flight
                    }
                })
                .sort((a, b) => b.flight.duration - a.flight.duration)
            const next = present[present.indexOf(kindOfPiece) + 1]
            const start =
                cursor +
                (kindOfPiece === TO_BANK && blastAt ? BLAST.lead : 0) +
                (kindOfPiece === SHIP_MOVE && seized ? NET.lead : 0) +
                (kindOfPiece === TO_BANK && given ? SACRIFICE.lead : 0)
            const each =
                group.length > 1 ? Math.min(STAGGER.each, STAGGER.most / (group.length - 1)) : 0
            let last = 0
            group.forEach(({ track, flight }, index) => {
                const own = start + index * each
                flights.set(track.piece, { start: own, ...flight })
                const cue =
                    kindOfPiece === STAR_IN
                        ? STAR_CUE
                        : kindOfPiece === TO_BANK && next === FROM_BANK
                          ? TRADE_CUE
                          : CUE
                last = Math.max(last, own + flight.duration * cue)
            })
            cursor = last
        }
        if (quick) {
            for (const track of tracks) {
                if (track.kind === undefined) continue
                flights.set(track.piece, { start: 0, duration: QUICK, arc: QUICK_ARC })
            }
        }
        // The map starts closing up halfway through the last flight, so a piece lands on it
        // as it settles.
        const lastHalfway = Math.max(
            roomAt + room,
            ...[...flights.values()].map((flight) => flight.start + flight.duration * SETTLE_CUE)
        )
        const settleFor = quick
            ? 0
            : this.differs(tracks, 2, 3) ||
                rings.some(({ keys }) => keys[1].shown !== keys[2].shown) ||
                this.moved(bankAt[1], bankAt[2])
              ? SETTLE
              : 0
        const settle = settleFor
        const settleAt = quick ? 0 : lastHalfway
        // The ship a move or discovery of the player's own sends.
        const acked = own && (isMove(action) || isDiscover(action)) ? action.ship : undefined
        // When a system's last piece has lifted away.
        const emptiedAt = (id: number) =>
            Math.max(
                0,
                ...tracks
                    .filter((track) => track.spots[1].systemId === id && flights.has(track.piece))
                    .map((track) => {
                        const flight = flights.get(track.piece)!
                        return flight.start + flight.duration * 0.4
                    })
            )
        // The Bank, its towers and its counts move together: room is made round it from its
        // centre, and it closes up with the map, or sooner, as soon as every system closing is
        // empty, so it moves while the pieces still fly rather than after them.
        const bankCentre = ringCentre(roomLayout.bank.outline)
        const bankRoomAt = roomAt + wave(arrivals, bankCentre)
        const closing = rings.filter(({ keys }) => keys[1].shown > 0 && keys[2].shown === 0)
        const bankSettleAt = Math.min(
            settleAt + wave(departures, bankCentre),
            closing.length > 0 ? Math.max(...closing.map(({ id }) => emptiedAt(id))) : Infinity
        )
        const ackFor = Math.max(ACK.rise, room)
        // What each effect draws with a moving piece, given once the effect knows its flight.
        const followers = new Map<number, Follow>()
        const follow: Follower = (piece, drawn) => followers.set(piece, drawn)
        for (const track of tracks) {
            const parts = this.parts.get(track.piece)
            if (parts?.body === undefined) throw Error('A piece is drawn before it moves')
            touchedPieces.push(parts.body)
            if (parts.shadow) touchedPieces.push(parts.shadow)
            const flight = flights.get(track.piece)
            // A stack's count, seen from above, moves with its lead star.
            const count = this.countNodes.get(track.piece)
            if (count) touchedPieces.push(count)
            const motion = this.pieceMotion(
                view,
                track.piece,
                track.spots,
                flight?.arc ?? 0,
                quick,
                (x, y, body, flown, settled) => {
                    if (count) setPose(count, { x, y })
                    followers.get(track.piece)?.(x, y, body, flown, settled)
                }
            )
            const [first, , third] = track.spots.map((spot) => onTable(view, spot.x, spot.y))
            if (acked === track.piece) {
                timeline.to(motion, { hover: 1, duration: ackFor, ease: 'power1.out' }, 0)
            }
            if (flight && track.kind === TO_BANK && blastAt) {
                // A piece the catastrophe destroys trembles harder and harder until it goes off.
                timeline.to(
                    motion,
                    { shake: 1, duration: BLAST.lead - 0.04 * TEMPO, ease: 'power1.in' },
                    flight.start - BLAST.lead
                )
            }
            if (flight && track === seized) {
                // Caught in the net, the ship rises as the beam strikes it.
                timeline.to(
                    motion,
                    { hover: 1, duration: NET.lead - NET.shoot, ease: 'power1.out' },
                    flight.start - NET.lead + NET.shoot
                )
            }
            if (room > 0) {
                timeline.to(
                    motion,
                    { g1: 1, duration: roomFor, ease: 'power2.inOut' },
                    track.spots[1].role === 'bank' ? bankRoomAt : roomAt + wave(arrivals, first!)
                )
            } else motion.g1 = 1
            if (flight) {
                timeline.to(motion, { f: 1, duration: flight.duration, ease: 'none' }, flight.start)
                if (!quick) {
                    timeline.to(
                        motion,
                        { hop: 1, duration: HOP.duration, ease: 'none' },
                        flight.start + flight.duration
                    )
                }
                // It turns into its new pose through the middle of its flight: a ship stands up as
                // a star, a star lies down as a ship, a captured ship turns round. A step without
                // an action swaps it at the top of its arc.
                const [start, , goes] = track.spots
                if (!samePose(start.pose, goes.pose) || start.role !== goes.role) {
                    const from = start.pose
                    const to = goes.pose
                    if (quick || from.kind === 'turning' || to.kind === 'turning') {
                        timeline.call(
                            () => {
                                motion.drawnLift = liftOf(goes)
                                this.swapPose(start, { ...goes, x: start.x, y: start.y })
                            },
                            undefined,
                            flight.start + flight.duration / 2
                        )
                    } else {
                        const turn = { t: 0 }
                        // Svelte draws the piece anew only as the turn starts, at its middle,
                        // where it takes its new place, and as it ends; every frame between is
                        // painted straight onto the elements drawn for the turn.
                        let stage = 0
                        let drawn: DrawnPiece = start
                        const paint = () => {
                            const parts = this.parts.get(track.piece)
                            if (drawn.pose.kind === 'turning') {
                                paintPyramid(view, drawn, parts?.body, parts?.shadow)
                            }
                        }
                        const pose = () => {
                            const t = turn.t
                            drawn = {
                                ...(t < 0.5 ? start : goes),
                                x: start.x,
                                y: start.y,
                                pose: t <= 0 ? from : t >= 1 ? to : { kind: 'turning', from, to, t }
                            }
                            motion.drawnLift = liftOf(drawn)
                            const now = t <= 0 ? 0 : t >= 1 ? 3 : t < 0.5 ? 1 : 2
                            if (now !== stage) {
                                stage = now
                                this.swapPose(start, drawn)
                            }
                            paint()
                        }
                        // A piece drawn anew as it comes down from flight takes up the frame.
                        const place = this.rewrites.get(track.piece)
                        this.rewrites.set(track.piece, () => {
                            place?.()
                            paint()
                        })
                        timeline.to(
                            progress(turn, pose),
                            {
                                t: 1,
                                duration: flight.duration * (TURN.to - TURN.from),
                                ease: 'power1.inOut'
                            },
                            flight.start + flight.duration * TURN.from
                        )
                    }
                }
                if (!quick) {
                    timeline.call(
                        () => {
                            const flying = new Set(this.flying)
                            flying.delete(track.piece)
                            this.flying = flying
                            this.landed = new Map([...this.landed, [track.piece, goes]])
                        },
                        undefined,
                        flight.start + flight.duration * DOWN_AMONG
                    )
                }
                if (start.role === 'bank') {
                    timeline.call(
                        () => {
                            const leaving = new Set(this.leavingBank)
                            leaving.delete(track.piece)
                            this.leavingBank = leaving
                        },
                        undefined,
                        flight.start
                    )
                }
                if (goes.role === 'bank') {
                    timeline.call(
                        () => (this.reachedBank = new Set([...this.reachedBank, track.piece])),
                        undefined,
                        flight.start + flight.duration
                    )
                }
            } else motion.f = 1
            if (settle > 0) {
                timeline.to(
                    motion,
                    { g3: 1, duration: settleFor, ease: 'power2.inOut' },
                    track.spots[2].role === 'bank'
                        ? bankSettleAt
                        : settleAt + wave(departures, third!)
                )
            } else motion.g3 = 1
        }

        for (const { id, keys } of rings) {
            const parts = this.systemParts.get(id)
            if (parts === undefined) continue
            if (parts.ring) touchedSystems.push(parts.ring)
            if (parts.label) touchedSystems.push(parts.label)
            for (const rider of parts.riders ?? []) touchedPieces.push(rider)
            const motion = this.ringMotion(view, parts, keys)
            const middle = ringCentre(keys[1].outline)
            if (room > 0) {
                timeline.to(
                    motion,
                    { g1: 1, duration: roomFor, ease: 'power2.inOut' },
                    roomAt + wave(arrivals, middle)
                )
            } else motion.g1 = 1
            // A system left empty closes as its last piece lifts away, not once the rest land.
            const closes = keys[1].shown > 0 && keys[2].shown === 0
            const emptied = emptiedAt(id)
            if (settle > 0) {
                timeline.to(
                    motion,
                    { g3: 1, duration: settleFor, ease: closes ? 'power2.out' : 'power2.inOut' },
                    closes ? Math.min(emptied, settleAt) : settleAt + wave(departures, middle)
                )
            } else motion.g3 = 1
        }

        // Each lane runs between its rings as they move, fading in to a ring that opens and out
        // from one that closes.
        if (this.laneNodes.size > 0) {
            const routes = [startLayout, roomLayout, endLayout].map(
                (layout) => new Map(lanesOf(layout).map((lane) => [lane.key, lane.points]))
            )
            for (const [key, node] of this.laneNodes) {
                const [first, middle, last] = routes.map((route) => route.get(key))
                const a = first ?? middle ?? last
                if (a === undefined) continue
                const b = middle ?? a
                const c = last ?? b
                const keys: Three<LaneKeys> = [
                    { points: a, shown: first ? 1 : 0 },
                    { points: b, shown: middle ? 1 : 0 },
                    { points: c, shown: last ? 1 : 0 }
                ]
                if (keys.every(({ points }) => points === a) && keys.every(({ shown }) => shown)) {
                    continue
                }
                touchedLanes.push(node)
                const motion = this.laneMotion(view, node, keys)
                const middlePoint = a[Math.floor(a.length / 2)]
                const at = middlePoint
                    ? onTable(view, middlePoint.x, middlePoint.y)
                    : { x: 0, y: 0 }
                if (room > 0) {
                    timeline.to(
                        motion,
                        { g1: 1, duration: roomFor, ease: 'power2.inOut' },
                        roomAt + wave(arrivals, at)
                    )
                } else motion.g1 = 1
                if (settle > 0) {
                    timeline.to(
                        motion,
                        { g3: 1, duration: settleFor, ease: 'power2.inOut' },
                        settleAt + wave(departures, at)
                    )
                } else motion.g3 = 1
            }
        }

        // The board eases into its new framing with the Bank, so the Bank moves on screen in one
        // line: as room is made when the map grows, else as it closes up.
        const grows = mapGrows(fromSystems, systemsOf(roomLayout))
        const reframeAt =
            room > 0 && (grows || settle === 0)
                ? { start: bankRoomAt, duration: roomFor }
                : settle > 0
                  ? { start: bankSettleAt, duration: settleFor }
                  : undefined
        if (shownBefore) {
            if (reframeAt) {
                timeline.to(
                    progress(reframe, writeCamera),
                    { u: 1, duration: reframeAt.duration, ease: 'power2.inOut' },
                    reframeAt.start
                )
            } else {
                reframe.u = 1
                writeCamera()
            }
        }

        if (this.bankNodes.size > 0) {
            const write = (g1: number, g3: number) => {
                const [a, b, c] = bankAt
                for (const node of this.bankNodes) {
                    setPose(node, {
                        x: (b.x - a.x) * g1 + (c.x - b.x) * g3,
                        y: (b.y - a.y) * g1 + (c.y - b.y) * g3
                    })
                }
            }
            const motion = { g1: room > 0 ? 0 : 1, g3: settle > 0 ? 0 : 1 }
            const bankMotion = progress(motion, () => write(motion.g1, motion.g3))
            if (room > 0) {
                timeline.to(
                    bankMotion,
                    { g1: 1, duration: roomFor, ease: 'power2.inOut' },
                    bankRoomAt
                )
            }
            if (settle > 0) {
                timeline.to(
                    bankMotion,
                    { g3: 1, duration: settleFor, ease: 'power2.inOut' },
                    bankSettleAt
                )
            }
        }

        for (const ripple of ripples) {
            const node = this.rippleNodes.get(ripple.id)
            if (node === undefined) continue
            if (ripple.id === -3) {
                // A ring where the travelling ship lifts off.
                const flight = traveller ? flights.get(traveller.piece) : undefined
                if (traveller && flight) {
                    this.landingRipple(timeline, view, node, traveller.spots[1], flight.start, {
                        x: ripple.x,
                        y: ripple.y
                    })
                }
                continue
            }
            if (ripple.id < 0) {
                // It goes off as the first piece is flung away.
                const flung = tracks
                    .filter((track) => track.kind === TO_BANK)
                    .map((track) => flights.get(track.piece)?.start ?? room)
                const start = flung.length > 0 ? Math.min(...flung) : room
                const burst = start - 0.04 * TEMPO
                this.blast(timeline, view, node, burst + (ripple.id === -2 ? BLAST.second : 0))
                continue
            }
            const track = tracks.find((candidate) => candidate.piece === ripple.id)
            const flight = flights.get(ripple.id)
            if (track === undefined || flight === undefined) continue
            // Where the piece touches down, the map having partly closed up under it.
            const landsAt = flight.start + flight.duration
            const [, , goes, rests] = track.spots.map((spot) => onTable(view, spot.x, spot.y))
            const closing =
                settle > 0
                    ? settling(
                          Math.min(
                              1,
                              Math.max(
                                  0,
                                  (landsAt - settleAt - wave(departures, rests!)) / settleFor
                              )
                          )
                      )
                    : 0
            this.landingRipple(timeline, view, node, track.spots[2], landsAt, {
                x: goes!.x + (rests!.x - goes!.x) * closing,
                y: goes!.y + (rests!.y - goes!.y) * closing
            })
        }

        // Each action's effect in its colour, timed by its flights.
        const flightOf = (track: { piece: number } | undefined) =>
            track ? flights.get(track.piece) : undefined
        if (blastAt) {
            const flung = tracks
                .filter((track) => track.kind === TO_BANK)
                .map((track) => flights.get(track.piece)?.start ?? room)
            const burst = (flung.length > 0 ? Math.min(...flung) : room) - 0.04 * TEMPO
            this.nova.play(timeline, view, blastAt, burst)
        }
        const outFlight = flightOf(traded?.out)
        const inFlight = flightOf(traded?.in)
        if (traded?.out && traded.in && outFlight && inFlight) {
            const poseOf = (piece: number) => this.pieces.get(piece)?.pose
            this.trade.play(
                timeline,
                view,
                traded.out,
                outFlight,
                traded.in,
                inFlight,
                poseOf,
                follow
            )
        }
        const buildFlight = flightOf(built)
        if (built && buildFlight) this.wireframe.play(timeline, view, built, buildFlight, follow)
        const travelFlight = flightOf(traveller)
        if (traveller && travelFlight)
            this.trail.play(timeline, view, traveller, travelFlight, follow)
        const givenFlight = flightOf(given)
        if (given && givenFlight) this.implosion.play(timeline, view, given, givenFlight)
        const seizedFlight = flightOf(seized)
        if (seized && seizedFlight) {
            this.capture.play(timeline, view, seized, seizedFlight, seizer, follow)
        }

        const bound = tracks.find((track) => track.piece === acked)?.spots[2].systemId
        const boundRing = bound === undefined ? undefined : this.systemParts.get(bound)?.ring
        if (boundRing) {
            styled.push(boundRing)
            // Bright while the ring grows and until the ship sets off, gone as it lands.
            const takeoff = acked === undefined ? 0 : (flights.get(acked)?.start ?? 0)
            this.pulse(timeline, boundRing, Math.max(ackFor, takeoff))
        }

        // Stack counts seen from above step aside while an action plays, and come back as it ends.
        if (!quick && this.countNodes.size > 0) {
            const counts = [...this.countNodes.values()]
            for (const node of counts) if (!touchedPieces.includes(node)) touchedPieces.push(node)
            timeline.fromTo(counts, { opacity: 1 }, { opacity: 0, duration: QUICK }, 0)
            timeline.fromTo(
                counts,
                { opacity: 0 },
                { opacity: 1, duration: QUICK, immediateRender: false },
                Math.max(QUICK, timeline.duration() - QUICK)
            )
        }

        // The token scales out of one card and into the other as the board's motion ends.
        const pass = quick ? QUICK : TOKEN.pass
        const passAt = Math.max(0, timeline.duration() - pass)
        const nodesOf = (presence: TokenPresence, ids: readonly string[]) =>
            ids.map((id) => presence.node(id)).filter((node) => node !== undefined)
        const scaleOut = (change: TokenChange, at: number) => {
            const nodes = nodesOf(change.presence, change.out)
            if (nodes.length === 0) return
            tokenNodes.push(...nodes)
            timeline.fromTo(
                nodes,
                { scale: 1, opacity: 1 },
                { scale: TOKEN.least, opacity: 0, duration: pass, ease: 'power1.in' },
                at
            )
        }
        if (turnPass) {
            scaleOut(turnPass, passAt)
            const into = nodesOf(turnPass.presence, turnPass.into)
            if (into.length > 0) {
                tokenNodes.push(...into)
                timeline.fromTo(
                    into,
                    { scale: TOKEN.least, opacity: 0 },
                    { scale: 1, opacity: 1, duration: pass, ease: 'power1.out' },
                    passAt
                )
            }
        }

        // The winner or draw token comes down onto its cards once the turn token has gone, in the
        // socket; stepping back from the end, it scales out as the turn token comes back.
        for (const ending of endings) {
            const at = turnPass ? passAt : Math.max(0, timeline.duration())
            scaleOut(ending, at)
            const into = nodesOf(ending.presence, ending.into)
            if (into.length === 0) continue
            tokenNodes.push(...into)
            timeline.fromTo(
                into,
                {
                    scale: quick ? TOKEN.least : WINNER.from,
                    rotation: quick ? 0 : WINNER.turn,
                    opacity: 0
                },
                {
                    scale: 1,
                    rotation: 0,
                    opacity: 1,
                    duration: quick ? QUICK : WINNER.set,
                    ease: 'power2.in'
                },
                // A quick step sets it down as the turn token goes, keeping within its time.
                turnPass && !quick ? passAt + pass : at
            )
        }

        end(timeline, () => {
            if (this.landMove === land) land()
        })
    }

    // A lane between the three tables, its route moving point by point with the rings it joins.
    private laneMotion(view: BoardView, node: SVGGElement, keys: Three<LaneKeys>) {
        const [a, b, c] = keys
        const same = a.points.length === b.points.length && b.points.length === c.points.length
        const state = { g1: 0, g3: 0 }
        const write = () => {
            const { g1, g3 } = state
            const points = same
                ? a.points.map((point, index) => {
                      const middle = b.points[index]!
                      const end = c.points[index]!
                      return {
                          x: point.x + (middle.x - point.x) * g1 + (end.x - middle.x) * g3,
                          y: point.y + (middle.y - point.y) * g1 + (end.y - middle.y) * g3
                      }
                  })
                : g3 > 0.5
                  ? c.points
                  : g1 > 0.5
                    ? b.points
                    : a.points
            this.writeLane(view, node, points)
            const shown = a.shown + (b.shown - a.shown) * g1 + (c.shown - b.shown) * g3
            // On the path and its dots each, not the group: a group's fade is drawn offscreen.
            for (const part of node.children) part.setAttribute('opacity', String(shown))
        }
        write()
        return progress(state, write)
    }

    private writeLane(view: BoardView, node: SVGGElement, points: readonly Point[]) {
        node.querySelector('path')?.setAttribute('d', lanePath(view, points))
        const ends = node.querySelectorAll('circle')
        const first = points[0]
        const last = points.at(-1)
        for (const [index, end] of [first, last].entries()) {
            const circle = ends[index]
            if (circle === undefined || end === undefined) continue
            const seen = onTable(view, end.x, end.y)
            circle.setAttribute('cx', String(seen.x))
            circle.setAttribute('cy', String(seen.y))
        }
    }

    // The ring a ship is bound for lights up in the mark's colour while it grows, then settles back.
    // The ring bright in the marks' cyan, easing into its own resting stroke, so nothing changes
    // as the move lands and the ring's style is its own again.
    private pulse(timeline: Timeline, ring: SVGPolygonElement, grows: number) {
        // Any fade the ring is in stops first, so its resting stroke is read, not a step of the fade.
        ring.style.transition = 'none'
        const rest = getComputedStyle(ring)
        const restStroke = rest.stroke
        const restOpacity = Number.parseFloat(rest.strokeOpacity) || 1
        const restWidth = Number.parseFloat(rest.strokeWidth) || 1.2
        const state = { u: 0 }
        const write = () => {
            const u = state.u
            ring.style.transition = 'none'
            ring.style.stroke = `color-mix(in srgb, var(--hw-mark) ${(1 - u) * 100}%, ${restStroke})`
            ring.style.strokeOpacity = String(1 + (restOpacity - 1) * u)
            ring.style.strokeWidth = String(3.4 + (restWidth - 3.4) * u)
        }
        write()
        timeline.to(progress(state, write), { u: 1, duration: ACK.pulse, ease: 'power1.in' }, grows)
    }

    private kindOf(leaves: string, goes: string, catastrophe: boolean): number {
        if (leaves === 'bank') return goes.startsWith('star') ? STAR_IN : FROM_BANK
        if (goes === 'bank') {
            return leaves.startsWith('ship') || catastrophe ? TO_BANK : ABANDONED
        }
        return SHIP_MOVE
    }

    // Whether any piece shifts between two of its spots.
    private differs(
        tracks: readonly { spots: Spots; kind: number | undefined }[],
        a: number,
        b: number
    ): boolean {
        return tracks.some(({ spots }) => !this.resting(spots[a]!, spots[b]!))
    }

    private flightOf(view: BoardView, start: DrawnPiece, landing: DrawnPiece) {
        const a = onTable(view, start.x, start.y)
        const b = onTable(view, landing.x, landing.y)
        const distance = Math.hypot(b.x - a.x, b.y - a.y)
        return {
            duration: (distance * FLIGHT.perUnit) / FLIGHT_SPEED,
            arc: Math.min(FLIGHT.highest, Math.max(FLIGHT.lowest, distance * FLIGHT.arc))
        }
    }

    // A piece's place on screen as a sum of its phases: room made (g1), its flight (f) with the
    // hop it lands with, and the map closing up (g3). Each progress writes the pose as it is set,
    // so a seek leaves it right.
    private pieceMotion(
        view: BoardView,
        piece: number,
        spots: Spots,
        arc: number,
        quick: boolean,
        follow?: Follow
    ) {
        const seen = this.mapFour(spots, (spot) => onTable(view, spot.x, spot.y))
        const lifts = this.mapFour(spots, liftOf)
        const state = { g1: 0, f: 0, g3: 0, hop: 0, hover: 0, shake: 0, drawnLift: lifts[0] }
        const write = () => {
            // The piece's nodes as drawn now: it is drawn anew as it comes down from flight.
            const { body, shadow } = this.parts.get(piece) ?? {}
            const [p0, p1, p2, p3] = seen
            const along = quick ? state.f : softly(state.f)
            // A doomed piece trembles harder and harder until it is flung away.
            const tremble =
                TREMBLE.amplitude *
                state.shake *
                Math.sin(state.shake * Math.PI * 2 * TREMBLE.shakes)
            const x =
                (p1.x - p0.x) * state.g1 +
                (p2.x - p1.x) * along +
                (p3.x - p2.x) * state.g3 +
                tremble
            const y = (p1.y - p0.y) * state.g1 + (p2.y - p1.y) * along + (p3.y - p2.y) * state.g3
            const lift =
                lifts[0] +
                (lifts[1] - lifts[0]) * state.g1 +
                (lifts[2] - lifts[1]) * state.f +
                (lifts[3] - lifts[2]) * state.g3
            // A chosen ship hovers as its move is taken, and its flight carries on from there.
            const height =
                arc * 4 * state.f * (1 - state.f) +
                HOP.height * Math.sin(Math.PI * state.hop) +
                ACK.hover * state.hover * (1 - state.f)
            const bodyY = y - (lift - state.drawnLift) * view.rise - height
            if (body) setPose(body, { x, y: bodyY })
            follow?.(x, y, bodyY, state.f, {
                x: (p3.x - p2.x) * state.g3,
                y: (p3.y - p2.y) * state.g3
            })
            if (shadow) {
                // A piece high over the table casts a smaller, fainter shadow.
                const high = Math.min(1, height / 70)
                setPose(shadow, { x, y, scale: 1 - 0.3 * high })
                shadow.style.opacity = String(1 - 0.55 * high)
            }
        }
        this.rewrites.set(piece, write)
        return progress(state, write)
    }

    // A ring and its name between the three tables, opening from a seed or closing to one.
    // The middle of a ring's outline, on screen.
    private centreOf(view: BoardView, outline: readonly Point[]): Point {
        const x = outline.reduce((sum, point) => sum + point.x, 0) / outline.length
        const y = outline.reduce((sum, point) => sum + point.y, 0) / outline.length
        return onTable(view, x, y)
    }

    private ringMotion(view: BoardView, parts: SystemParts, keys: Three<Keys>) {
        const [a, b, c] = keys
        const same = a.outline.length === b.outline.length && b.outline.length === c.outline.length
        const state = { g1: 0, g3: 0 }
        const write = () => {
            const { g1, g3 } = state
            const outline = same
                ? a.outline.map((point, index) => {
                      const middle = b.outline[index]!
                      const end = c.outline[index]!
                      return {
                          x: point.x + (middle.x - point.x) * g1 + (end.x - middle.x) * g3,
                          y: point.y + (middle.y - point.y) * g1 + (end.y - middle.y) * g3
                      }
                  })
                : g3 > 0.5
                  ? c.outline
                  : g1 > 0.5
                    ? b.outline
                    : a.outline
            // A ring opening is at full strength a third of the way, so it is seen to grow.
            const opens = b.shown > a.shown ? Math.min(1, g1 * 3) : g1
            const shown = a.shown + (b.shown - a.shown) * opens + (c.shown - b.shown) * g3
            parts.ring?.setAttribute('points', ringPoints(view, outline))
            parts.ring?.setAttribute('opacity', String(shown))
            const spot = labelSpot(view, outline)
            parts.label?.setAttribute('x', String(spot.x))
            parts.label?.setAttribute('y', String(spot.y))
            parts.label?.setAttribute('opacity', String(shown))
            // Its badges keep their place by its ring, as its centre moves.
            if (parts.riders) {
                const from = this.centreOf(view, a.outline)
                const now = this.centreOf(view, outline)
                for (const rider of parts.riders) {
                    setPose(rider, { x: now.x - from.x, y: now.y - from.y })
                }
            }
        }
        write()
        return progress(state, write)
    }

    private landingRipple(
        timeline: Timeline,
        view: BoardView,
        node: SVGEllipseElement,
        landing: DrawnPiece,
        at: number,
        spot: Point
    ) {
        node.setAttribute('cx', String(spot.x))
        node.setAttribute('cy', String(spot.y))
        const reach = PYRAMID_BASE[landing.size] * 0.6
        const state = { u: 0 }
        const write = () => {
            const radius = reach * (1 + (RIPPLE.grow - 1) * state.u)
            node.setAttribute('rx', String(radius))
            node.setAttribute('ry', String(radius * view.tilt))
            node.setAttribute('opacity', String(state.u === 0 ? 0 : RIPPLE.opacity * (1 - state.u)))
        }
        const motion = progress(state, write)
        write()
        timeline.to(motion, { u: 1, duration: RIPPLE.duration, ease: 'power2.out' }, at)
    }

    private blast(timeline: Timeline, view: BoardView, node: SVGEllipseElement, at: number) {
        const state = { u: 0 }
        const write = () => {
            const radius = BLAST.radius * (0.15 + 0.85 * state.u)
            node.setAttribute('rx', String(radius))
            node.setAttribute('ry', String(radius * view.tilt))
            node.setAttribute('stroke-width', String(6 * (1 - state.u) + 1))
            node.setAttribute('opacity', String(state.u === 0 ? 0 : 0.85 * (1 - state.u)))
        }
        const motion = progress(state, write)
        write()
        timeline.to(motion, { u: 1, duration: BLAST.duration, ease: 'power2.out' }, Math.max(0, at))
    }

    // Whether a piece already stands where it lands, as it is drawn there.
    private resting(start: DrawnPiece, landing: DrawnPiece): boolean {
        return (
            start.x === landing.x &&
            start.y === landing.y &&
            liftOf(start) === liftOf(landing) &&
            start.pose.kind === landing.pose.kind
        )
    }

    // A ship that turns round where it is: one captured within its system.
    private turns(start: DrawnPiece, landing: DrawnPiece): boolean {
        return start.pose.kind === 'ship' && !samePose(start.pose, landing.pose)
    }

    // The piece keeps its place while taking its new pose.
    private swapPose(start: DrawnPiece, drawn: DrawnPiece) {
        const pieces = new Map(this.pieces)
        pieces.set(start.piece, drawn)
        this.pieces = pieces
    }

    // Progress values a timeline tweens; each setter writes the drawing, so a seek leaves it right.
    private mapThree<T, U>(items: Three<T>, f: (item: T) => U): Three<U> {
        return [f(items[0]), f(items[1]), f(items[2])]
    }

    private mapFour<T, U>(items: Four<T>, f: (item: T) => U): Four<U> {
        return [f(items[0]), f(items[1]), f(items[2]), f(items[3])]
    }

    private moved(a: Point, b: Point): boolean {
        return a.x !== b.x || a.y !== b.y
    }

    // A ring shrunk towards its middle, where a new one opens from or a closing one goes.
    private seed(outline: readonly Point[]): Point[] {
        const centre = {
            x: outline.reduce((sum, point) => sum + point.x, 0) / outline.length,
            y: outline.reduce((sum, point) => sum + point.y, 0) / outline.length
        }
        return outline.map((point) => ({
            x: centre.x + (point.x - centre.x) * RING_SEED,
            y: centre.y + (point.y - centre.y) * RING_SEED
        }))
    }

    // The frame a step draws in: the one it ends in, padded below to stand as tall on screen as the
    // one before it, so the board held where it stood while the step frames it anew overflows no box
    // that has already shrunk. Padded short of the board's box, so the board keeps its size and its
    // top, and the padding falls away as the step lands with nothing moving.
    private heldFrame(
        before: TableLayout['frame'],
        after: TableLayout['frame'],
        box: number | undefined
    ): TableLayout['frame'] {
        if (box === undefined) return after
        const fit = (frame: TableLayout['frame']) => Math.min(box / frame.width, 1 / frame.height)
        const tall = (before.height * fit(before)) / fit(after)
        // Short of the box, which is measured in 5% steps.
        const room = 0.95 / fit(after)
        return { ...after, height: Math.max(after.height, Math.min(tall, room)) }
    }

    private sameFrame(a: TableLayout['frame'], b: TableLayout['frame']): boolean {
        return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
    }
}
