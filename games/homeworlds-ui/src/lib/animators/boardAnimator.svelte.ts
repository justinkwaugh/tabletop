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
import type { Point } from '@tabletop/common'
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
import { tokenHolder } from '$lib/model/turnToken.svelte.js'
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
import { PYRAMID_BASE, solid } from '$lib/board/pyramid.js'
import { PLASTIC_INK } from '$lib/board/ink.js'
import { onTable, project, type BoardView } from '$lib/board/view.js'
import { lanePath, lanesOf } from '$lib/board/lanes.js'
import { paintPyramid } from './paintPyramid.js'
import { setPose } from './svgPose.js'
import { TEMPO } from './tempo.js'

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
const HOP = { height: 3, duration: 0.15 * TEMPO }
const RIPPLE = { duration: HOP.duration, grow: 1.9, opacity: 0.5 }
// A catastrophe goes off as two shockwaves in its colour, the second just after the first, and
// flings its pieces off to the Bank; `lead` is how long they tremble first.
const BLAST = { duration: 0.5 * TEMPO, radius: 120, lead: 0.38 * TEMPO, second: 0.08 * TEMPO }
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
// A ring that opens or closes grows from, or shrinks to, this share of its size.
const RING_SEED = 0.35
const LANDING_INK = '#d8deff'

type Timeline = gsap.core.Timeline
type Step = TransitionStep<HydratedHomeworldsGameState, AnimationContext>
type Parts = { body?: SVGGElement; shadow?: SVGElement }
// A system's ring and name, and what rides with it as it moves: its catastrophe badges.
type SystemParts = { ring?: SVGPolygonElement; label?: SVGTextElement; riders?: Set<SVGGElement> }
// Where a piece stands as the move begins, once room is made, once it has moved, and at the end.
type Spots = readonly [DrawnPiece, DrawnPiece, DrawnPiece, DrawnPiece]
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

// A ship captured is caught in a laser net: a beam lashes out like a whip from the ship it is
// captured with, over the pieces between, bowing by `bow` of its length, and reaches it in
// `shoot`; its lash dies down over `settle`. Where it strikes a net opens round the ship, a sphere
// of lattice `size` times the ship, tilted `tilt` degrees and turning `turns` half-turns, and lifts
// it. The ship is held for `lead` in all, then pulled over to its captor's side `pull` times slower
// than a flight, on an arc `tow` times as high, as room is made for it.
const NET = {
    shoot: 0.09 * TEMPO,
    settle: 0.16 * TEMPO,
    bow: 0.35,
    size: 1.05,
    tilt: -16,
    turns: 1.6,
    lead: 0.32 * TEMPO,
    pull: 1.6,
    tow: 0.6
}
// A capture is drawn in red, the colour that captures.
const CAPTURE_INK = PLASTIC_INK[PyramidColor.Red]
// A ship that moves or discovers flies in yellow, the colour that travels: a yellow ring where it
// lifts off and where it lands, and a comet's tail `tail` units long behind it, `wide` across at
// the ship round a `core` as bright. The ship lets go of the tail `at` through its flight, its
// loose head tapering over `taper` ship widths.
const TRAVEL = { tail: 160, wide: 18, core: 6 }
const LET_GO = { at: 0.7, taper: 0.9 }
// As it lifts off, `count` sparks thrown out across the table, gone by `duration` however far the
// ship flies.
const SPARKS = { count: 11, duration: 0.5 * TEMPO }
// A ship built is drawn in green, the colour that builds: as it leaves the Bank its wireframe is
// traced edge by edge where it will land, through `trace` of its flight, and it settles into the
// frame, which fades over `fade` hops; a green ripple where it lands.
const WIRE = { show: 0.04 * TEMPO, trace: 0.8, fade: 1.6 }
// A trade is drawn in blue, the colour that trades: a spiral of `arms` turning `spin` times on
// the table where the ships swap, each arm `turns` round, and a slack tether between glowing orbs
// at the two ships' tips, `orb` of a ship's width, bowing up to `sag` and swaying `sways` times,
// current running along it `dash` apart from the ship given up to the one taken. As the ships
// pass the tether lets go, its halves whipping back over `release`, and the ships fly on alone;
// the spiral fades over `fade` hops once the new ship lands, as its ripple spreads.
const TRADE = {
    arms: 2,
    turns: 1.4,
    spin: 1.2,
    dash: 14,
    fade: 1.6,
    sag: 34,
    sways: 2,
    orb: 0.24,
    release: 0.16 * TEMPO
}
// A ship sacrificed gives up its power in its own colour: for `lead` before it lifts off, rings
// close in on it over the table, faster and faster, and a sphere of light closes on it. As they
// meet a glow flares under it, and one mote for each pip, each an action it grants, bursts out of
// it over `burst` and is thrown up out of sight, all gone `after` it lifts off, as it flies on to
// the Bank.
const SACRIFICE = { lead: 0.24 * TEMPO, burst: 0.1 * TEMPO, after: 0.42 * TEMPO }
// A catastrophe is drawn in its colour: heat builds under the system, flickering, as its pieces
// tremble and fades over `cool` once it goes off; then a white flash over the pieces for `flash`,
// a fireball spreading over the table for `fireball`, a glow round each shockwave, and `count`
// shards thrown out across the table, gone by `shards`.
const BOOM = {
    cool: 0.1 * TEMPO,
    fireball: 0.36 * TEMPO,
    flash: 0.14 * TEMPO,
    shards: 0.55 * TEMPO,
    count: 18
}
const TRADE_INK = PLASTIC_INK[PyramidColor.Blue]
const BUILD_INK = PLASTIC_INK[PyramidColor.Green]
const TRAVEL_INK = PLASTIC_INK[PyramidColor.Yellow]

const softly = gsap.parseEase('power1.inOut')
const settling = gsap.parseEase('power2.inOut')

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
    // Whether a move is playing: the counts on stacks in systems step aside until it lands.
    moving = $state(false)
    // The pieces in flight still to lift off the Bank, and those landed in it, while a move plays:
    // the Bank's counts change only as a piece leaves or reaches its tower.
    leavingBank: ReadonlySet<number> = $state(new Set())
    reachedBank: ReadonlySet<number> = $state(new Set())
    // The ripples a move's landings leave on the table.
    ripples: readonly Ripple[] = $state([])
    // Whether a capture's beam and net are drawn.
    beam = $state(false)
    net = $state(false)
    // Whether a build's wireframe is drawn.
    build = $state(false)
    private buildNode: SVGGElement | undefined
    // Whether a trade's spiral and tether are drawn.
    trade = $state(false)
    private swirlNode: SVGGElement | undefined
    private tetherNode: SVGGElement | undefined
    private tetherFrontNode: SVGGElement | undefined
    // Whether a travelling ship's trail is drawn.
    trail = $state(false)
    private trailNode: SVGGElement | undefined
    private sparksNode: SVGGElement | undefined
    // Whether a catastrophe's heat, flash, fireball and shards are drawn, and in what colour.
    boom = $state(false)
    boomInk = $state('#fff')
    boomLight = $state('#fff')
    private boomNode: SVGGElement | undefined
    private boomFrontNode: SVGGElement | undefined
    // Whether a sacrifice's rings, light and motes are drawn, and in what colour.
    sacrifice = $state(false)
    sacrificeInk = $state('#fff')
    sacrificeLight = $state('#fff')
    private sacrificeNode: SVGGElement | undefined
    private sacrificeFrontNode: SVGGElement | undefined

    private readonly parts = new Map<number, Parts>()
    // While a move plays, how to draw each piece it moves, for a piece drawn anew as it comes down
    // from flight, and the nodes to put back at rest when it is over.
    private readonly rewrites = new Map<number, () => void>()
    private touched: SVGElement[] | undefined
    private readonly systemParts = new Map<number, SystemParts>()
    private readonly countNodes = new Map<number, SVGGElement>()
    private readonly rippleNodes = new Map<number, SVGEllipseElement>()
    private readonly laneNodes = new Map<string, SVGGElement>()
    private beamNode: SVGGElement | undefined
    private readonly netNodes = new Map<'back' | 'front', SVGGElement>()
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

    netAt(side: 'back' | 'front'): Attachment<SVGGElement> {
        return (node) => {
            this.netNodes.set(side, node)
            return () => {
                if (this.netNodes.get(side) === node) this.netNodes.delete(side)
            }
        }
    }

    readonly swirlAt: Attachment<SVGGElement> = (node) => {
        this.swirlNode = node
        return () => {
            if (this.swirlNode === node) this.swirlNode = undefined
        }
    }

    readonly tetherFrontAt: Attachment<SVGGElement> = (node) => {
        this.tetherFrontNode = node
        return () => {
            if (this.tetherFrontNode === node) this.tetherFrontNode = undefined
        }
    }

    readonly tetherAt: Attachment<SVGGElement> = (node) => {
        this.tetherNode = node
        return () => {
            if (this.tetherNode === node) this.tetherNode = undefined
        }
    }

    readonly buildAt: Attachment<SVGGElement> = (node) => {
        this.buildNode = node
        return () => {
            if (this.buildNode === node) this.buildNode = undefined
        }
    }

    readonly sparksAt: Attachment<SVGGElement> = (node) => {
        this.sparksNode = node
        return () => {
            if (this.sparksNode === node) this.sparksNode = undefined
        }
    }

    readonly boomAt: Attachment<SVGGElement> = (node) => {
        this.boomNode = node
        return () => {
            if (this.boomNode === node) this.boomNode = undefined
        }
    }

    readonly boomFrontAt: Attachment<SVGGElement> = (node) => {
        this.boomFrontNode = node
        return () => {
            if (this.boomFrontNode === node) this.boomFrontNode = undefined
        }
    }

    readonly sacrificeAt: Attachment<SVGGElement> = (node) => {
        this.sacrificeNode = node
        return () => {
            if (this.sacrificeNode === node) this.sacrificeNode = undefined
        }
    }

    readonly sacrificeFrontAt: Attachment<SVGGElement> = (node) => {
        this.sacrificeFrontNode = node
        return () => {
            if (this.sacrificeFrontNode === node) this.sacrificeFrontNode = undefined
        }
    }

    readonly trailAt: Attachment<SVGGElement> = (node) => {
        this.trailNode = node
        return () => {
            if (this.trailNode === node) this.trailNode = undefined
        }
    }

    readonly beamAt: Attachment<SVGGElement> = (node) => {
        this.beamNode = node
        return () => {
            if (this.beamNode === node) this.beamNode = undefined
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
        // A player who asks for reduced motion sees each state at rest, as on a page load.
        if (from === undefined || !ANIMATED_KINDS.has(kind) || prefersReducedMotion.current) return
        const presenting = this.session.presentingState
        if (presenting !== undefined && presenting === this.abandoned) return
        this.abandoned = undefined
        const quick = action === undefined
        const view = this.session.view
        const seats = { nearId: this.session.nearId, farId: this.session.farId }
        const wide = this.session.wideMap
        const box = this.session.boardBox
        const lay = (systems: readonly StarSystem[], bankWay?: BankWay) =>
            tableLayout(systems, seats, view, wide, box, bankWay)

        // Your own move starts from the table as you saw it, with any homeworld you were building.
        const own = kind === 'own-action'
        const startLayout = own ? this.layout : lay(from.starMap.systems)
        const before = own ? this.pieces : drawnPieces(startLayout, from.starMap.bank())
        const fromSystems = own ? systemsOf(startLayout) : from.starMap.systems
        const fromBank = [...before.values()]
            .filter((drawn) => drawn.role === 'bank')
            .map((drawn) => drawn.piece)
        const toSystems = to.starMap.systems
        const toBank = to.starMap.bank()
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
        this.moving = !quick
        this.ripples = ripples
        this.beam = seizer !== undefined
        this.net = seized !== undefined
        this.trail = traveller !== undefined
        this.build = built !== undefined
        this.trade = traded?.in !== undefined && traded.out !== undefined
        this.sacrifice = given !== undefined
        this.boom = !quick && blastAt !== undefined
        if (isCatastrophe(action)) {
            this.boomInk = PLASTIC_INK[action.color]
            this.boomLight = this.lighter(PLASTIC_INK[action.color], 0.7)
        }
        if (given) {
            this.sacrificeInk = PLASTIC_INK[given.spots[0].color]
            this.sacrificeLight = this.lighter(PLASTIC_INK[given.spots[0].color], 0.65)
        }
        // The turn token passes from card to card: both hold it while the step plays.
        const tokenFrom = tokenHolder(from)
        const tokenTo = tokenHolder(to)
        const tokenPasses = tokenFrom !== tokenTo
        if (tokenPasses) {
            this.session.turnToken.held = [tokenFrom, tokenTo].filter(
                (id): id is string => id !== undefined
            )
        }
        const tokenNodes: HTMLElement[] = []
        const drawing = performance.now()
        await tick()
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
        animationContext.actionTimeline.add(timeline, wait)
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
            this.rewrites.clear()
            this.touched = undefined
            this.leavingBank = new Set()
            this.reachedBank = new Set()
            this.moving = false
            this.ripples = []
            this.beam = false
            this.net = false
            this.trail = false
            this.build = false
            this.trade = false
            this.sacrifice = false
            this.boom = false
            if (tokenPasses) {
                gsap.set(tokenNodes, { clearProps: 'transform,opacity' })
                this.session.turnToken.held = tokenTo === undefined ? [] : [tokenTo]
            }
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
        // How far the beam and net have come, and where the ship seized and the ship seizing it
        // are drawn as they move.
        const seize = { beam: 0, reach: 0, net: 0, spin: 0, whip: 0 }
        const held = { x: 0, y: 0, body: 0 }
        const holder = { x: 0, body: 0 }
        let drawSeize = () => {}
        const follows = new Map<
            number,
            (x: number, y: number, body: number, flown: number, settled: Point) => void
        >()
        // The wireframe a ship built settles into, set once its flight is known.
        let building: (settled: Point) => void = () => {}
        if (built) follows.set(built.piece, (_x, _y, _body, _flown, settled) => building(settled))
        // A trade's tether between the ship sent back and the one taken, as they fly.
        let tethering: (end: number, x: number, body: number) => void = () => {}
        if (traded?.out && traded.in) {
            follows.set(traded.out.piece, (x, _y, body) => tethering(0, x, body))
            follows.set(traded.in.piece, (x, _y, body) => tethering(1, x, body))
        }
        // The travelling ship's trail, set once its flight is known.
        let travelling: (x: number, y: number, body: number, flown: number) => void = () => {}
        if (traveller) {
            follows.set(traveller.piece, (x, y, body, flown) => travelling(x, y, body, flown))
        }
        if (seized) {
            follows.set(seized.piece, (x, y, body) => {
                Object.assign(held, { x, y, body })
                drawSeize()
            })
        }
        if (seizer) {
            follows.set(seizer.piece, (x, _y, body) => {
                Object.assign(holder, { x, body })
                drawSeize()
            })
        }
        for (const track of tracks) {
            const parts = this.parts.get(track.piece)
            if (parts?.body === undefined) throw Error('A piece is drawn before it moves')
            touchedPieces.push(parts.body)
            if (parts.shadow) touchedPieces.push(parts.shadow)
            const flight = flights.get(track.piece)
            // A stack's count, seen from above, moves with its lead star.
            const count = this.countNodes.get(track.piece)
            if (count) touchedPieces.push(count)
            const follow = follows.get(track.piece)
            const motion = this.pieceMotion(
                view,
                track.piece,
                track.spots,
                flight?.arc ?? 0,
                quick,
                count
                    ? (x, y, body, flown, settled) => {
                          setPose(count, { x, y })
                          follow?.(x, y, body, flown, settled)
                      }
                    : follow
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
                            this.progress(turn, pose),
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
                    this.progress(reframe, writeCamera),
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
            const bankMotion = this.progress(motion, () => write(motion.g1, motion.g3))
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

        const boomNode = this.boomNode
        const boomFront = this.boomFrontNode
        if (this.boom && blastAt && boomNode && boomFront) {
            const flung = tracks
                .filter((track) => track.kind === TO_BANK)
                .map((track) => flights.get(track.piece)?.start ?? room)
            const burst = (flung.length > 0 ? Math.min(...flung) : room) - 0.04 * TEMPO
            const centre = onTable(view, blastAt.x, blastAt.y)
            const reach = Math.max(
                40,
                ...blastAt.outline.map((point) => {
                    const seen = onTable(view, point.x, point.y)
                    return Math.hypot(seen.x - centre.x, (seen.y - centre.y) / view.tilt)
                })
            )
            // The heat builds as the pieces tremble.
            const heats = BLAST.lead - 0.04 * TEMPO
            const begins = burst - heats
            const lasts = Math.max(BOOM.shards, BLAST.second + BLAST.duration) + (burst - begins)
            const [heat, fireball, shockGlow, shardGlow, shards] = [
                '.heat',
                '.fireball',
                '.shock-glow',
                '.shard-glow',
                '.shard'
            ].map((part) => boomNode.querySelector(part))
            const flash = boomFront.querySelector('.flash')
            const ellipse = (rx: number, ry: number) =>
                `M ${centre.x - rx} ${centre.y} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`
            const clamp = (value: number) => Math.min(1, Math.max(0, value))
            const easeOut = gsap.parseEase('power2.out')
            const state = { t: 0 }
            const draw = () => {
                const live = state.t > 0 && state.t < lasts
                boomNode.setAttribute('opacity', live ? '1' : '0')
                boomFront.setAttribute('opacity', live ? '1' : '0')
                const after = state.t - (burst - begins)
                // Heat building under the system as its pieces tremble, flickering.
                if (after < BOOM.cool) {
                    const build = clamp(state.t / heats)
                    const flicker = 0.85 + 0.15 * Math.sin(state.t * 90)
                    const fade = after > 0 ? 1 - after / BOOM.cool : 1
                    const radius = reach * (0.7 + 0.25 * build)
                    heat?.setAttribute('d', ellipse(radius, radius * view.tilt))
                    heat?.setAttribute('opacity', String(0.75 * build * build * flicker * fade))
                } else heat?.setAttribute('d', '')
                if (after <= 0) {
                    for (const node of [fireball, shockGlow, shardGlow, shards, flash]) {
                        node?.setAttribute('d', '')
                    }
                    return
                }
                // The fireball spreading over the table.
                const ball = clamp(after / BOOM.fireball)
                const ballRadius = reach * (0.5 + 1.1 * easeOut(ball))
                fireball?.setAttribute(
                    'd',
                    ball < 1 ? ellipse(ballRadius, ballRadius * view.tilt) : ''
                )
                fireball?.setAttribute('opacity', String((1 - ball) ** 2.2))
                // A flash over the pieces.
                const bright = clamp(after / BOOM.flash)
                const flashRadius = reach * (0.6 + 0.6 * bright)
                flash?.setAttribute(
                    'd',
                    bright < 1
                        ? `M ${centre.x - flashRadius} ${centre.y - reach * 0.3} a ${flashRadius} ${flashRadius * 0.8} 0 1 0 ${flashRadius * 2} 0 a ${flashRadius} ${flashRadius * 0.8} 0 1 0 ${-flashRadius * 2} 0`
                        : ''
                )
                flash?.setAttribute('opacity', String(0.9 * (1 - bright) ** 2))
                // A glow round each shockwave ring, as the board draws them.
                let glow = ''
                for (const delay of [0, BLAST.second]) {
                    const u = clamp((after - delay) / BLAST.duration)
                    if (u <= 0 || u >= 1) continue
                    const radius = BLAST.radius * (0.15 + 0.85 * easeOut(u))
                    glow += ellipse(radius, radius * view.tilt)
                }
                shockGlow?.setAttribute('d', glow)
                shockGlow?.setAttribute(
                    'opacity',
                    String(0.45 * (1 - clamp(after / BLAST.duration)))
                )
                // Shards thrown out across the table.
                const out = clamp(after / BOOM.shards)
                const spread = easeOut(out)
                const strength = out < 1 ? (1 - out) ** 0.8 : 0
                let lines = ''
                for (let index = 0; index < BOOM.count; index++) {
                    const turn = ((index + 0.43 * (index % 3)) / BOOM.count) * Math.PI * 2
                    const far = reach * (0.3 + (1.5 + 0.35 * (index % 4)) * spread)
                    const near = far - reach * 0.32 * (1 - 0.6 * spread)
                    const at = (distance: number) => ({
                        x: centre.x + distance * Math.cos(turn),
                        y: centre.y + distance * Math.sin(turn) * view.tilt
                    })
                    const a = at(near)
                    const b = at(far)
                    lines += `M${a.x},${a.y}L${b.x},${b.y}`
                }
                for (const node of [shardGlow, shards]) {
                    node?.setAttribute('d', out < 1 ? lines : '')
                    node?.setAttribute('opacity', String(strength))
                }
            }
            draw()
            timeline.to(
                this.progress(state, draw),
                { t: lasts, duration: lasts, ease: 'none' },
                Math.max(0, begins)
            )
        }

        const tradeIn = traded?.in
        const tradeOut = traded?.out
        const inFlight = tradeIn ? flights.get(tradeIn.piece) : undefined
        const outFlight = tradeOut ? flights.get(tradeOut.piece) : undefined
        if (tradeIn && tradeOut && inFlight && outFlight) {
            // From the old ship lifting off to the new one landing.
            const begins = outFlight.start
            const lands = inFlight.start + inFlight.duration
            const size = PYRAMID_BASE[tradeIn.spots[2].size]
            const state = { shown: 0, u: 0, cut: 0 }
            const swirlNode = this.swirlNode
            const tetherNode = this.tetherNode
            const tetherFront = this.tetherFrontNode
            const arms = swirlNode ? [...swirlNode.querySelectorAll('path')] : []
            const lines = tetherNode ? [...tetherNode.querySelectorAll('path')] : []
            const orbs = tetherFront ? [...tetherFront.querySelectorAll('path')] : []
            // Where the ships swap.
            const swap = tradeIn.spots[2]
            // Each ship's tip as it flies, from where it stood, as it is drawn: it turns as it flies.
            const ends = [tradeOut, tradeIn].map((track) => ({
                piece: track.piece,
                from: track.spots[0],
                x: 0,
                body: 0
            }))
            const tipOf = (end: (typeof ends)[number]) => {
                const pose = this.pieces.get(end.piece)?.pose ?? end.from.pose
                const shape = solid(end.from.size, pose)
                const at = project(view, [
                    end.from.x + shape.apex[0],
                    end.from.y + shape.apex[1],
                    shape.apex[2]
                ])
                return { x: at.x + end.x, y: at.y + end.body }
            }
            tethering = (end, x, body) => {
                Object.assign(ends[end]!, { x, body })
                draw()
            }
            // The ships pass where they are nearest, on their flights as scheduled.
            const placeAt = (
                track: { spots: Spots },
                flight: { start: number; duration: number; arc: number },
                t: number
            ) => {
                const f = Math.min(1, Math.max(0, (t - flight.start) / flight.duration))
                const [, a, b] = this.mapFour(track.spots, (spot) => onTable(view, spot.x, spot.y))
                const along = softly(f)
                return {
                    x: a.x + (b.x - a.x) * along,
                    y: a.y + (b.y - a.y) * along - flight.arc * 4 * f * (1 - f)
                }
            }
            let passes = inFlight.start
            let nearest = Infinity
            for (let t = inFlight.start; t <= outFlight.start + outFlight.duration; t += 0.005) {
                const p = placeAt(tradeOut, outFlight, t)
                const q = placeAt(tradeIn, inFlight, t)
                const apart = Math.hypot(q.x - p.x, q.y - p.y)
                if (apart < nearest) {
                    nearest = apart
                    passes = t
                }
            }
            const circle = ({ x, y }: Point, radius: number) =>
                `M ${x - radius} ${y} a ${radius} ${radius} 0 1 0 ${radius * 2} 0 a ${radius} ${radius} 0 1 0 ${-radius * 2} 0`
            const draw = () => {
                swirlNode?.setAttribute('opacity', String(state.shown))
                // Arms of a spiral on the table, turning as the ships swap.
                const grow = 0.6 + 0.4 * state.shown
                const spiral = Array.from({ length: TRADE.arms }, (_, arm) => {
                    const points = Array.from({ length: 28 }, (_, index) => {
                        const t = index / 27
                        const turn =
                            (arm / TRADE.arms + t * TRADE.turns + state.u * TRADE.spin) *
                            Math.PI *
                            2
                        const reach = size * grow * (0.18 + 0.82 * t)
                        const point = onTable(
                            view,
                            swap.x + reach * Math.cos(turn),
                            swap.y + reach * Math.sin(turn)
                        )
                        return `${point.x} ${point.y}`
                    })
                    return `M ${points.join(' L ')}`
                }).join(' ')
                for (const path of arms) path.setAttribute('d', spiral)

                // Faded on each path's own stroke or fill (Board's --shown), not as a group, so
                // nothing larger than a path is drawn offscreen.
                const shown = String(state.shown * (1 - state.cut))
                tetherNode?.style.setProperty('--shown', shown)
                tetherFront?.style.setProperty('--shown', shown)
                // A glowing orb at each ship's tip, the tether tied to it.
                const [p, q] = [tipOf(ends[0]!), tipOf(ends[1]!)]
                const radius = size * TRADE.orb * (1 - 0.5 * state.cut)
                orbs[0]?.setAttribute('d', `${circle(p, radius)} ${circle(q, radius)}`)
                orbs[1]?.setAttribute('d', `${circle(p, radius * 0.4)} ${circle(q, radius * 0.4)}`)
                // A slack line between the orbs, bowed to one side and swaying as the ships fly.
                // As they pass it lets go, each half whipping back to its ship.
                const length = Math.hypot(q.x - p.x, q.y - p.y) || 1
                const bow =
                    Math.min(TRADE.sag, length * 0.25) *
                    (0.55 + 0.45 * Math.sin(state.u * Math.PI * 2 * TRADE.sways))
                const across = { x: -(q.y - p.y) / length, y: (q.x - p.x) / length }
                let d: string
                if (state.cut <= 0) {
                    const control = {
                        x: (p.x + q.x) / 2 + across.x * bow,
                        y: (p.y + q.y) / 2 + across.y * bow + bow * 0.3
                    }
                    d = `M ${p.x} ${p.y} Q ${control.x} ${control.y} ${q.x} ${q.y}`
                } else {
                    const left = 1 - state.cut
                    const whip = TRADE.sag * 0.8 * Math.sin(state.cut * Math.PI) * left
                    const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
                    const half = (start: Point, side: number) => {
                        const free = {
                            x: start.x + (mid.x - start.x) * left,
                            y: start.y + (mid.y - start.y) * left
                        }
                        const control = {
                            x: (start.x + free.x) / 2 + across.x * whip * side,
                            y: (start.y + free.y) / 2 + across.y * whip * side
                        }
                        return `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${free.x} ${free.y}`
                    }
                    d = `${half(p, 1)} ${half(q, -1)}`
                }
                for (const path of lines) path.setAttribute('d', d)
                // Current runs from the ship given up to the one taken.
                lines.at(-1)?.setAttribute('stroke-dashoffset', String(-state.u * TRADE.dash * 12))
            }
            const motion = this.progress(state, draw)
            draw()
            timeline.to(motion, { shown: 1, duration: HOP.duration, ease: 'power1.out' }, begins)
            timeline.to(
                motion,
                { u: 1, duration: lands + HOP.duration * TRADE.fade - begins, ease: 'none' },
                begins
            )
            timeline.to(motion, { cut: 1, duration: TRADE.release, ease: 'power2.out' }, passes)
            timeline.to(
                motion,
                { shown: 0, duration: HOP.duration * TRADE.fade, ease: 'power1.in' },
                lands
            )
        }

        const buildFlight = built ? flights.get(built.piece) : undefined
        const buildNode = this.buildNode
        if (built && buildFlight && buildNode) {
            // The new ship's wireframe where it lands, carried as the map closes up.
            const goes = built.spots[2]
            const shape = solid(goes.size, goes.pose)
            const corners = [...shape.base, shape.apex]
            const settledAt = { x: 0, y: 0 }
            const seen = (index: number) => {
                const [x, y, z] = corners[index]!
                const point = project(view, [goes.x + x, goes.y + y, z])
                return { x: point.x + settledAt.x, y: point.y + settledAt.y }
            }
            // The face it lies on first, then the open base standing up, then its ridges.
            const edges: [number, number][] = [
                [0, 3],
                [3, 4],
                [4, 0],
                [3, 2],
                [2, 1],
                [1, 0],
                [2, 4],
                [1, 4]
            ]
            const wires = [...buildNode.querySelectorAll<SVGPathElement>('.wire, .wire-glow')]
            const state = { trace: 0, shown: 0 }
            const draw = () => {
                const traced = state.trace * edges.length
                const d = edges
                    .map(([a, b], index) => {
                        const part = Math.min(1, Math.max(0, traced - index))
                        if (part <= 0) return ''
                        const start = seen(a)
                        const end = seen(b)
                        const x = start.x + (end.x - start.x) * part
                        const y = start.y + (end.y - start.y) * part
                        return `M ${start.x} ${start.y} L ${x} ${y}`
                    })
                    .join(' ')
                for (const wire of wires) wire.setAttribute('d', d)
                buildNode.setAttribute('opacity', String(state.shown))
            }
            building = (settled) => {
                Object.assign(settledAt, settled)
                draw()
            }
            const motion = this.progress(state, draw)
            draw()
            const lands = buildFlight.start + buildFlight.duration
            timeline.to(motion, { shown: 1, duration: WIRE.show, ease: 'none' }, buildFlight.start)
            timeline.to(
                motion,
                { trace: 1, duration: buildFlight.duration * WIRE.trace, ease: 'power1.inOut' },
                buildFlight.start
            )
            timeline.to(
                motion,
                { shown: 0, duration: HOP.duration * WIRE.fade, ease: 'power1.in' },
                lands
            )
        }

        const travelFlight = traveller ? flights.get(traveller.piece) : undefined
        const trailNode = this.trailNode
        if (traveller && travelFlight && trailNode) {
            const size = PYRAMID_BASE[traveller.spots[0].size]
            const sparkNode = this.sparksNode
            if (sparkNode) {
                // Where the ship lifts off, a flash and sparks thrown out across the table.
                const spot = traveller.spots[1]
                const at = (reach: number, turn: number) =>
                    onTable(view, spot.x + reach * Math.cos(turn), spot.y + reach * Math.sin(turn))
                const [flash, glow, sparks] = [...sparkNode.children]
                const burst = { u: 0 }
                const drawSparks = () => {
                    const u = burst.u
                    const strength = u > 0 && u < 1 ? Math.min(1, u / 0.08) * (1 - u) ** 0.8 : 0
                    sparkNode.setAttribute('opacity', String(strength > 0 ? 1 : 0))
                    const steps = 24
                    flash?.setAttribute(
                        'points',
                        Array.from({ length: steps }, (_, index) => {
                            const point = at(size * 0.55, (index / steps) * Math.PI * 2)
                            return `${point.x},${point.y}`
                        }).join(' ')
                    )
                    flash?.setAttribute('opacity', String(0.55 * Math.max(0, 1 - u / 0.3)))
                    const out = 1 - (1 - u) ** 2
                    const lines = Array.from({ length: SPARKS.count }, (_, index) => {
                        const turn = ((index + 0.37 * (index % 3)) / SPARKS.count) * Math.PI * 2
                        const far = size * (0.5 + (1.3 + 0.25 * (index % 4)) * out)
                        const near = far - size * 0.38 * (1 - 0.6 * out)
                        const a = at(near, turn)
                        const b = at(far, turn)
                        return `M${a.x},${a.y}L${b.x},${b.y}`
                    }).join('')
                    for (const line of [glow, sparks]) {
                        line?.setAttribute('d', lines)
                        line?.setAttribute('opacity', String(strength))
                    }
                }
                drawSparks()
                timeline.to(
                    this.progress(burst, drawSparks),
                    { u: 1, duration: SPARKS.duration, ease: 'none' },
                    travelFlight.start
                )
            }

            // The trail follows the ship's body through the points it has passed.
            const base = onTable(view, traveller.spots[0].x, traveller.spots[0].y)
            const lift = size * 0.4 * view.rise
            const ribbons = [...trailNode.querySelectorAll('.glow, .core')]
            const passed: Point[] = []
            const shown = { u: 1 }
            // How far the ship has let go of its trail, 0 to 1.
            const loose = { u: 0 }
            const ribbon = (wide: number) => {
                if (passed.length < 2) return ''
                const left: string[] = []
                const right: string[] = []
                // Distance back from the head, for the loose head's taper.
                const back: number[] = new Array(passed.length).fill(0)
                for (let index = passed.length - 2; index >= 0; index--) {
                    const a = passed[index]!
                    const b = passed[index + 1]!
                    back[index] = back[index + 1]! + Math.hypot(a.x - b.x, a.y - b.y)
                }
                const taper = size * LET_GO.taper * loose.u
                passed.forEach((point, index) => {
                    const before = passed[Math.max(0, index - 1)]!
                    const after = passed[Math.min(passed.length - 1, index + 1)]!
                    const dx = after.x - before.x
                    const dy = after.y - before.y
                    const length = Math.hypot(dx, dy) || 1
                    const half =
                        (wide / 2) *
                        (index / (passed.length - 1)) *
                        (taper > 0 ? Math.min(1, back[index]! / taper) : 1)
                    left.push(`${point.x - (dy / length) * half},${point.y + (dx / length) * half}`)
                    right.push(
                        `${point.x + (dy / length) * half},${point.y - (dx / length) * half}`
                    )
                })
                return [...left, ...right.reverse()].join(' ')
            }
            const drawTrail = () => {
                trailNode.style.setProperty('--shown', String(shown.u))
                ribbons[0]?.setAttribute('points', ribbon(TRAVEL.wide))
                ribbons[1]?.setAttribute('points', ribbon(TRAVEL.core))
            }
            travelling = (x, _y, body, flown) => {
                const point = { x: base.x + x, y: base.y + body - lift }
                const last = passed.at(-1)
                // The ship lets go of its trail as it comes down, so it drops out of it rather
                // than the trail running into its top; the loose head tapers to a point.
                const free = flown >= LET_GO.at
                loose.u = free ? Math.min(1, (flown - LET_GO.at) / ((1 - LET_GO.at) * 0.5)) : 0
                // Once let go, the trail stays where it was.
                if (free) {
                    drawTrail()
                    return
                }
                if (flown > 0 && (!last || Math.hypot(point.x - last.x, point.y - last.y) > 1.5)) {
                    passed.push(point)
                    let length = 0
                    for (let index = passed.length - 1; index > 0; index--) {
                        const a = passed[index]!
                        const b = passed[index - 1]!
                        length += Math.hypot(a.x - b.x, a.y - b.y)
                        if (length > TRAVEL.tail) {
                            passed.splice(0, index - 1)
                            break
                        }
                    }
                } else if (last) {
                    passed[passed.length - 1] = point
                }
                drawTrail()
            }
            drawTrail()
            timeline.to(
                this.progress(shown, drawTrail),
                { u: 0, duration: HOP.duration, ease: 'power1.in' },
                travelFlight.start + travelFlight.duration
            )
        }

        const givenFlight = given ? flights.get(given.piece) : undefined
        const sacrificeNode = this.sacrificeNode
        const sacrificeFront = this.sacrificeFrontNode
        if (given && givenFlight && sacrificeNode && sacrificeFront) {
            const size = PYRAMID_BASE[given.spots[0].size]
            const spot = given.spots[1]
            const base = onTable(view, spot.x, spot.y)
            const middle = { x: base.x, y: base.y - size * 0.4 * view.rise }
            const [rings, ringCores, flash] = ['.glow', '.core', '.flash'].map((part) =>
                sacrificeNode.querySelector(part)
            )
            const [lightGlow, light] = ['.front-glow', '.front-core'].map((part) =>
                sacrificeFront.querySelector(part)
            )
            const pips = given.spots[0].size
            const ellipse = (centre: Point, rx: number, ry: number) =>
                `M ${centre.x - rx} ${centre.y} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`
            const clamp = (value: number) => Math.min(1, Math.max(0, value))
            // Seconds since the rings began to close.
            const state = { t: 0 }
            const lasts = SACRIFICE.lead + SACRIFICE.after
            const draw = () => {
                const live = state.t > 0 && state.t < lasts
                sacrificeNode.setAttribute('opacity', live ? '1' : '0')
                sacrificeFront.setAttribute('opacity', live ? '1' : '0')
                const inward = clamp(state.t / SACRIFICE.lead)
                const after = state.t - SACRIFICE.lead
                // Three rings, one after another, each closing faster as it nears the ship.
                let table = ''
                for (const index of [0, 1, 2]) {
                    const p = clamp((inward - index * 0.2) / 0.6)
                    if (p <= 0 || p >= 1) continue
                    const radius = size * (0.4 + 1.9 * (1 - p * p))
                    table += ellipse(base, radius, radius * view.tilt)
                }
                rings?.setAttribute('d', table)
                ringCores?.setAttribute('d', table)
                rings?.setAttribute('opacity', String(0.5 * Math.min(1, inward * 2)))
                ringCores?.setAttribute('opacity', String(Math.min(1, inward * 2)))
                let air = ''
                if (after <= 0) {
                    // The sphere closing on the ship, brighter as it shrinks.
                    const shrink = inward * inward
                    const radius = size * (0.55 + 1.3 * (1 - shrink))
                    if (inward > 0) air = ellipse(middle, radius, radius)
                    lightGlow?.setAttribute('opacity', String(0.35 * shrink))
                    light?.setAttribute('opacity', String(0.8 * shrink))
                } else {
                    // The motes, spreading out of the ship, then thrown up as they fade.
                    const out = clamp(after / SACRIFICE.burst)
                    const up = clamp(
                        (after - SACRIFICE.burst / 2) / (SACRIFICE.after - SACRIFICE.burst / 2)
                    )
                    for (let index = 0; index < pips; index++) {
                        const turn = -Math.PI / 2 + ((index - (pips - 1) / 2) * Math.PI) / 3.2
                        const spread = size * 0.75 * (1 - (1 - out) ** 3)
                        const x = middle.x + Math.cos(turn) * spread
                        const y = middle.y + Math.sin(turn) * spread * 0.9 - size * 3.2 * up * up
                        const radius = size * 0.15 * (1 - up) ** 0.5
                        if (radius > 0) air += ellipse({ x, y }, radius, radius)
                    }
                    lightGlow?.setAttribute('opacity', '0.5')
                    light?.setAttribute('opacity', '1')
                }
                lightGlow?.setAttribute('d', air)
                light?.setAttribute('d', air)
                // The glow flaring under the ship as it lifts off.
                const flare = clamp(after / SACRIFICE.after)
                const radius = size * (0.7 + 1.1 * (1 - (1 - flare) ** 2))
                flash?.setAttribute('d', after > 0 ? ellipse(base, radius, radius * view.tilt) : '')
                flash?.setAttribute('opacity', String((1 - flare) ** 1.5))
            }
            draw()
            timeline.to(
                this.progress(state, draw),
                { t: lasts, duration: lasts, ease: 'none' },
                Math.max(0, givenFlight.start - SACRIFICE.lead)
            )
        }

        const seizedFlight = seized ? flights.get(seized.piece) : undefined
        if (seized && seizedFlight) {
            const netSides = [this.netNodes.get('back'), this.netNodes.get('front')]
            const netLines = netSides.map((node) => [
                ...(node?.querySelectorAll('[data-part="line"]') ?? [])
            ])
            const netRims = netSides.flatMap((node) => [
                ...(node?.querySelectorAll('circle') ?? [])
            ])
            const beamNode = this.beamNode
            const lines = beamNode ? [...beamNode.querySelectorAll('path')] : []
            const [base] = [seized.spots[0]].map((spot) => onTable(view, spot.x, spot.y))
            const source = seizer ? onTable(view, seizer.x, seizer.y) : undefined
            const reach = PYRAMID_BASE[seized.spots[0].size] * 0.75
            const aim = (size: DrawnPiece['size']) => PYRAMID_BASE[size] * 0.4 * view.rise
            drawSeize = () => {
                if (netSides.some(Boolean) && base) {
                    // A lattice sphere round the ship: its rim, three lines of latitude, and three
                    // meridians turning about its upright axis, each line's far half behind the
                    // ship and its near half in front.
                    const grown = settling(Math.min(1, seize.net))
                    const fading = Math.max(0, seize.net - 1)
                    const radius = reach * NET.size * grown
                    const x = base.x + held.x
                    const y = base.y + held.body - aim(seized.spots[0].size)
                    const halves: [string, string][] = []
                    for (const index of [0, 1, 2]) {
                        // A line of latitude: its upper half is the far side.
                        const height = (index - 1) * 0.55
                        const across = radius * Math.sqrt(1 - height * height)
                        const cy = height * radius
                        const ry = across * 0.3
                        const arc = (sweep: number) =>
                            `M ${-across} ${cy} A ${across} ${ry} 0 0 ${sweep} ${across} ${cy}`
                        halves.push([arc(1), arc(0)])
                    }
                    for (const index of [0, 1, 2]) {
                        // A meridian: the half turned towards the viewer is near.
                        const angle = seize.spin * Math.PI * NET.turns + (index * Math.PI) / 3
                        const rx = radius * Math.abs(Math.cos(angle))
                        const arc = (sweep: number) =>
                            `M 0 ${-radius} A ${rx} ${radius} 0 0 ${sweep} 0 ${radius}`
                        const right = arc(1)
                        const left = arc(0)
                        halves.push(
                            Math.sin(angle) * Math.cos(angle) >= 0 ? [left, right] : [right, left]
                        )
                    }
                    netSides.forEach((node, side) => {
                        node?.setAttribute('transform', `translate(${x} ${y}) rotate(${NET.tilt})`)
                        node?.setAttribute(
                            'opacity',
                            String(seize.net === 0 ? 0 : Math.min(1, seize.net * 3) * (1 - fading))
                        )
                        netLines[side]?.forEach((line, index) =>
                            line.setAttribute('d', halves[index]?.[side] ?? '')
                        )
                    })
                    for (const rim of netRims) rim.setAttribute('r', String(radius))
                }
                if (source && seizer && base && lines.length > 0) {
                    const x1 = source.x + holder.x
                    const y1 = source.y + holder.body - aim(seizer.size)
                    const x2 = base.x + held.x
                    const y2 = base.y + held.body - aim(seized.spots[0].size)
                    // A curve bowed up over the pieces between, lashing and snaking as it shoots
                    // out and dying down to a steady arc; drawn as far as it has reached.
                    const length = Math.hypot(x2 - x1, y2 - y1)
                    const slack = Math.pow(1 - seize.whip, 1.5)
                    const bow = NET.bow * (1 + 0.9 * slack * Math.cos(seize.whip * Math.PI * 2.5))
                    const sway = 0.35 * slack * Math.sin(seize.whip * Math.PI * 3)
                    const across =
                        length > 0
                            ? { x: -(y2 - y1) / length, y: (x2 - x1) / length }
                            : { x: 0, y: 0 }
                    const cx = (x1 + x2) / 2 + across.x * sway * length
                    const cy = (y1 + y2) / 2 - bow * length + across.y * sway * length
                    const t = seize.reach
                    const ax = x1 + (cx - x1) * t
                    const ay = y1 + (cy - y1) * t
                    const tipX = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2
                    const tipY = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2
                    for (const line of lines) {
                        line.setAttribute('d', `M ${x1} ${y1} Q ${ax} ${ay} ${tipX} ${tipY}`)
                    }
                    beamNode?.setAttribute('opacity', String(seize.beam))
                }
            }
            const seizing = this.progress(seize, drawSeize)
            drawSeize()
            const seizeAt = seizedFlight.start - NET.lead
            const lands = seizedFlight.start + seizedFlight.duration
            // The beam lashes out to the ship, the net opens where it strikes and turns as the ship
            // is held and pulled over, and both fade as it lands.
            timeline.to(seizing, { beam: 1, duration: 0.02, ease: 'none' }, seizeAt)
            timeline.to(
                seizing,
                { whip: 1, duration: NET.shoot + NET.settle, ease: 'none' },
                seizeAt
            )
            timeline.to(seizing, { reach: 1, duration: NET.shoot, ease: 'power1.in' }, seizeAt)
            timeline.to(
                seizing,
                { net: 1, duration: NET.lead - NET.shoot, ease: 'none' },
                seizeAt + NET.shoot
            )
            timeline.to(
                seizing,
                { spin: 1, duration: lands - seizeAt - NET.shoot, ease: 'none' },
                seizeAt + NET.shoot
            )
            timeline.to(
                seizing,
                { net: 2, beam: 0, duration: seizedFlight.duration * 0.4, ease: 'power1.in' },
                lands - seizedFlight.duration * 0.4
            )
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
        if (tokenPasses) {
            const pass = quick ? QUICK : TOKEN.pass
            const at = Math.max(0, timeline.duration() - pass)
            const out = this.session.turnToken.node(tokenFrom)
            const into = this.session.turnToken.node(tokenTo)
            if (out) {
                tokenNodes.push(out)
                timeline.fromTo(
                    out,
                    { scale: 1, opacity: 1 },
                    { scale: TOKEN.least, opacity: 0, duration: pass, ease: 'power1.in' },
                    at
                )
            }
            if (into) {
                tokenNodes.push(into)
                timeline.fromTo(
                    into,
                    { scale: TOKEN.least, opacity: 0 },
                    { scale: 1, opacity: 1, duration: pass, ease: 'power1.out' },
                    at
                )
            }
        }

        animationContext.afterAnimations(() => {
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
        return this.progress(state, write)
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
        timeline.to(
            this.progress(state, write),
            { u: 1, duration: ACK.pulse, ease: 'power1.in' },
            grows
        )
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
        follow?: (x: number, y: number, body: number, flown: number, settled: Point) => void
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
        return this.progress(state, write)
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
        return this.progress(state, write)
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
        const motion = this.progress(state, write)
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
        const motion = this.progress(state, write)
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
    private progress<T extends Record<string, number>>(state: T, write: () => void): T {
        return new Proxy(state, {
            set: (target, key, value) => {
                const done = Reflect.set(target, key, value)
                write()
                return done
            }
        })
    }

    private mapThree<T, U>(items: Three<T>, f: (item: T) => U): Three<U> {
        return [f(items[0]), f(items[1]), f(items[2])]
    }

    private mapFour<T, U>(items: Four<T>, f: (item: T) => U): Four<U> {
        return [f(items[0]), f(items[1]), f(items[2]), f(items[3])]
    }

    // A colour mixed `share` of the way to white.
    private lighter(hex: string, share: number): string {
        const channels = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
        return `rgb(${channels.map((value) => Math.round(value + (255 - value) * share)).join(' ')})`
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
