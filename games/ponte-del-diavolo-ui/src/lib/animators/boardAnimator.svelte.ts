import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type { AnimationContext, TransitionStep } from '@tabletop/frontend-components'
import {
    ActionType,
    MachineState,
    type Bridge,
    type HydratedPonteBoard,
    type HydratedPonteGameState,
    type Square,
    type Tile
} from '@tabletop/ponte-del-diavolo'
import type { MoveInterrupter, PonteGameSession } from '$lib/model/session.svelte.js'
import { TILE_HEIGHT, WATER_LEVEL, type BoardView } from '$lib/board/view.js'
import { tileSlab } from '$lib/board/tileSprite.js'
import { footFoam, sideLip, sideWater, waterRing } from '$lib/board/waterShapes.js'
import { poseOf, setPose } from './svgPose.js'
import { ANIMATED_KINDS, QUICK, isQuick } from './motion.js'
import { bridgeKey, tileKey } from '$lib/board/pieceKeys.js'
import { lightOf } from '$lib/board/pieces.js'
import { CROWN_HEIGHT } from '$lib/board/bridgeShape.js'

// A bridge built drops into place from `height` squares up, fading in over `appear` as it
// starts and gathering speed until it lands at `fall`, its shadow on the tiles coming over the
// last `settle`; ripples run out from its tiles (chosen over laying it course by course).
const DROP = { height: 0.5, fall: 0.34, appear: 0.08, settle: 0.08 }

// When a live move's piece stands: its tile out of the water or its bridge landed, in seconds.
export function landingOf(type: string): number {
    if (type === ActionType.BuildBridge) return DROP.fall
    if (type === ActionType.PlaceTile) return RISE.duration
    return 0
}

// A live move's water has settled by SETTLED seconds: its foam has thinned away, and its ripples
// stop there, the faint far edge of each cut off over its last `RIPPLE.taper`, so the next move
// waits no longer for them.
const SETTLED = 0.6

// The points a move gains rise as "+N" from where it scored, an island's middle or just above a
// bridge's crown, `rise` board units over `duration`: from `tile` into a tile's rise, as it stands clear
// of the water, or `bridge` into a bridge's drop, just before it lands. The player's count on
// their card runs with it.
export const GAIN = { duration: 0.4, rise: 12, tile: 0.2, bridge: 0.2 }
// The glow of the turn a move ends fades in over `duration` as its last tile stands clear of its
// water, from `tileAt`, or once its bridge has landed. It may come while the move's points still
// rise.
const GLOW = { duration: 0.18, tileAt: 0.42 }
// A bridge's points rise from this far above its crown, in board units, clear of its stones.
const ABOVE_CROWN = 14
// At the end each scoring network's points fade in over `duration`: as the last "+N" fades out
// (its last `overlap`), as the last tile stands or bridge lands, or at once after a pass.
const NETWORKS = { duration: 0.18, overlap: 0.15 }

// A placed tile rises out of the lagoon: seen dimly under the water, it breaks the surface and
// stands up to its height, the water on its top running off over its sides, ripples spreading
// round it. Its top starts `depth` below the water, in squares.
const RISE = { duration: 0.5, ease: 'power2.out', depth: 0.14 }
// The share of the rise's time at which its top breaks the surface, under RISE's ease.
const SURFACE = 1 - Math.sqrt(1 - RISE.depth / (RISE.depth + TILE_HEIGHT - WATER_LEVEL))
// The film of water on its top dries from the middle out as it runs off every edge. Times in
// seconds after its top breaks the surface.
const FILM = { start: 0, dry: 0.26, soft: 0.35, thin: 0.6, opacity: 0.85 }
// The sheet of water pouring down its sides, `by` out from them, and its bright lip, from when
// its top breaks the surface until it stands.
const FALL = { by: 0.03, opacity: 0.85, lip: 0.95, lipWidth: 1.4 }
// Foam thrown out round its foot where the sheet lands, its inner edge leaving the tile as it
// spreads and thins, out to `reach` squares.
const FOAM = { start: 0, duration: 0.45, reach: 0.22, opacity: 0.9 }
// Seen through the water, the stone shows this strongly.
const UNDER = { opacity: 0.45, appear: 0.1 }
// A ripple spreading from its foot `reach` squares out over `duration`, a light crest with a
// darker trough just inside it, rounding out as it goes; cut short, it fades out over the last
// `taper` of its time.
const RIPPLE = { start: 0.08, duration: 0.4, reach: 0.6, crest: 0.6, trough: 0.25, taper: 0.15 }
// The shine round its foot comes as it stands still.
const MENISCUS = { start: 0.3, fade: 0.2 }
// A phone can take a few hundred milliseconds to draw the frame a new tile first shows in, and
// GSAP's clock jumps over any stall shorter than half a second, skipping the rise. While a move
// raises a tile, a stall longer than STALL counts as one ordinary frame instead, so the rise runs
// late but whole. GSAP cannot report its setting, so its default is put back as the move lands;
// steps without an action keep the default and their time limit.
const STALL = { threshold: 100, frame: 33 }
const GSAP_STALL = { threshold: 500, frame: 33 }
// A step that raises or sinks more tiles than this, such as a history jump, shows them at once.
const JUMP_LIMIT = 4

type Timeline = gsap.core.Timeline
type Step = TransitionStep<HydratedPonteGameState, AnimationContext>
export type TileMotion = 'rise' | 'sink'
// Points a move gained, shown rising at `x`, `y` on the board.
export type Gain = { key: number; points: number; x: number; y: number }
// The turn a move ends: its tiles' squares, or its bridge's key.
export type Turn = { tiles: readonly string[]; bridge: string | undefined }
// The parts of a moving tile the animator moves.
export type TilePart =
    | 'body'
    | 'under'
    | 'clip'
    | 'fall'
    | 'lip'
    | 'dry-stop'
    | 'wet-stop'
    | 'foam'
    | 'crest'
    | 'trough'
    | 'shadow'
    | 'meniscus'

type WaterNodes = {
    body: SVGElement
    under: SVGElement
    clip: SVGElement
    fall: SVGElement
    lip: SVGElement
    dryStop: SVGElement
    wetStop: SVGElement
    foam: SVGElement
}

// The share of a ripple's run, from 0 to 1, where it is cut short.
function cutOf(start: number): number {
    return Math.min(1, (SETTLED - start) / RIPPLE.duration)
}

// A ripple round a tile, written to its nodes as its time is set: `at` is the share of its run
// played, 0 to 1, and `cut` where it ends, short of 1 if its faint far edge is cut off.
class Ripple {
    private played = 1
    cut = 1

    constructor(
        private readonly view: BoardView,
        private readonly square: Square,
        private readonly crest: SVGElement,
        private readonly trough: SVGElement
    ) {}

    get at() {
        return this.played
    }

    set at(at: number) {
        this.played = at
        const p = 1 - (1 - at) ** 2
        const by = 0.03 + RIPPLE.reach * p
        const fade = at >= 1 ? 0 : 1 - p
        const taper = this.cut < 1 ? Math.min(Math.max((this.cut - at) / RIPPLE.taper, 0), 1) : 1
        const { view, square, crest, trough } = this
        crest.setAttribute('d', waterRing(view, square, by))
        crest.setAttribute('opacity', `${RIPPLE.crest * fade ** 1.5 * taper}`)
        trough.setAttribute('d', waterRing(view, square, Math.max(0.005, by - 0.04)))
        trough.setAttribute('opacity', `${RIPPLE.trough * fade * taper}`)
    }
}

// A moving tile and the water round it, written to their nodes as each value is set, so a seek
// leaves them where its time says. `h` is how high its top stands above the lagoon's bed, in
// squares; the rest run from 0 to 1.
class TileWater {
    private height = TILE_HEIGHT
    private dried = 1
    private fallen = 1
    private foamed = 1

    constructor(
        private readonly view: BoardView,
        private readonly square: Square,
        private readonly nodes: WaterNodes,
        readonly ripple: Ripple
    ) {}

    get h() {
        return this.height
    }

    set h(h: number) {
        this.height = h
        const { body, under, clip } = this.nodes
        const y = this.view.lift(TILE_HEIGHT - h)
        setPose(body, { y })
        setPose(under, { y })
        clip.setAttribute(
            'd',
            h > WATER_LEVEL ? tileSlab(this.view, this.square, WATER_LEVEL, h) : 'M0 0Z'
        )
        this.writeFall()
    }

    // How far the top has dried, from its middle out.
    get dry() {
        return this.dried
    }

    // The film dries in a soft patch spreading from the middle: clear inside `edge`, as wet as
    // the film `FILM.soft` beyond it, the last of it thinning as it runs off the corners.
    set dry(dry: number) {
        this.dried = dry
        const { dryStop, wetStop } = this.nodes
        const edge = dry * (1 + FILM.soft)
        dryStop.setAttribute('offset', `${Math.min(1, edge)}`)
        wetStop.setAttribute('offset', `${Math.min(1, edge + FILM.soft)}`)
        const thinning = Math.max(0, (dry - FILM.thin) / (1 - FILM.thin))
        wetStop.setAttribute('stop-opacity', `${FILM.opacity * (1 - thinning)}`)
    }

    // How far the water pouring down the sides has fallen away.
    get fall() {
        return this.fallen
    }

    set fall(fall: number) {
        this.fallen = fall
        this.writeFall()
    }

    get foam() {
        return this.foamed
    }

    set foam(foam: number) {
        this.foamed = foam
        const node = this.nodes.foam
        const outer = 0.02 + FOAM.reach * foam
        const inner = (FOAM.reach * 0.8 * Math.max(0, foam - 0.3)) / 0.7
        node.setAttribute('d', footFoam(this.view, this.square, inner, outer))
        node.setAttribute('opacity', `${FOAM.opacity * (1 - foam * foam)}`)
    }

    // The water pouring down the sides: from the top's edge to the lagoon, its top falling to
    // the water as it runs out.
    private writeFall() {
        const { fall, lip } = this.nodes
        const h = this.height
        const high = h - (h - WATER_LEVEL) * Math.min(Math.max(this.fallen, 0), 1)
        const wet = h > WATER_LEVEL && this.fallen < 1
        fall.setAttribute(
            'd',
            wet ? sideWater(this.view, this.square, FALL.by, WATER_LEVEL, high) : 'M0 0Z'
        )
        fall.setAttribute('opacity', `${FALL.opacity}`)
        lip.setAttribute('d', wet ? sideLip(this.view, this.square, FALL.by, high) : 'M0 0')
        lip.setAttribute('opacity', `${FALL.lip * (1 - this.fallen)}`)
        lip.setAttribute('stroke-width', `${FALL.lipWidth}`)
    }
}

// The board's part in each step: tiles rise out of the lagoon or sink back, bridges drop in or
// lift off, the move's points rise from where it scored and its turn's glow fades in, all on the
// step's timelines. Tiles and bridges are known by their keys (board/pieceKeys.ts).
export class BoardAnimator implements MoveInterrupter {
    // What the board draws. A replay plays several actions before the visible state catches
    // up, so each animated action leaves the board as it ended until that state lands.
    tiles: Tile[] = $derived.by(() => this.session.gameState.board.tiles)
    bridges: Bridge[] = $derived.by(() => this.session.gameState.board.bridges)
    // The tiles rising or sinking, each drawn in parts while it moves.
    moving: ReadonlyMap<string, TileMotion> = $state.raw(new Map())
    // The bridges dropping in or lifting off.
    building: ReadonlyMap<string, 'build' | 'unbuild'> = $state.raw(new Map())
    // The tiles a bridge dropping in sends ripples out from.
    rippling: ReadonlySet<string> = $state.raw(new Set())
    // The points the move playing gains, rising over the board.
    gains: readonly Gain[] = $state.raw([])
    // The turn a tile or bridge ends, whose glow fades in as the move plays. Shown as the game
    // opens, or by Undo or history, the glow is simply there.
    leadGlow: Turn | undefined = $state.raw(undefined)
    // The last finished turn as the last step left it, which the board glows until a state is
    // published: in a replay of several actions the published state stays as it was until the
    // last has played.
    reachedTurn: Turn | undefined = $state.raw(undefined)
    // The board the game ended on, whose networks show their points while the ending move
    // plays, ahead of the state.
    endingBoard: HydratedPonteBoard | undefined = $state.raw(undefined)

    private readonly nodes = new Map<string, SVGElement>()
    private readonly bridgeNodes = new Map<string, SVGElement>()
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private readonly tweened = new Set<object>()
    private landMove: (() => void) | undefined
    private timeline: Timeline | undefined
    // Each rising gain's node.
    private readonly gainNodes = new Map<number, SVGElement>()
    private readonly glowNodes = new Set<SVGElement>()
    private readonly networkNodes = new Set<SVGElement>()
    private gainCount = 0

    constructor(private readonly session: PonteGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        this.session.moveInterrupter = this
        const stopHearing = this.session.onPublish(({ intent }) => {
            // The published state shows the networks the ending move showed ahead of it. A
            // silent history swap reaches no step, so the move playing goes with the position it
            // played on.
            if (intent === 'silent') this.interrupt()
            else this.settleNetworks()
            // After the interrupt, whose landing marks the turn its move reached.
            this.reachedTurn = undefined
        })
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            stopHearing()
            if (this.session.moveInterrupter === this) this.session.moveInterrupter = undefined
            this.interrupt()
        }
    }

    interrupt() {
        this.settleNetworks()
        const land = this.landMove
        if (land === undefined) return
        this.timeline?.kill()
        gsap.killTweensOf([...this.tweened])
        land()
    }

    // Whether the water round a tile is drawn: while it moves, and while a bridge dropping on it
    // sends out ripples.
    wet(key: string): boolean {
        return this.moving.has(key) || this.rippling.has(key)
    }

    // A gain's "+N", which rises while its move plays.
    gain(key: number): Attachment<SVGElement> {
        return (node) => {
            this.gainNodes.set(key, node)
            return () => {
                if (this.gainNodes.get(key) === node) this.gainNodes.delete(key)
            }
        }
    }

    // The glow of the turn the move playing ends, faded in as it plays.
    readonly glowPart: Attachment<SVGElement> = (node) => {
        this.glowNodes.add(node)
        return () => {
            this.glowNodes.delete(node)
        }
    }

    // A network's points, faded in as the game ends.
    readonly networkPart: Attachment<SVGElement> = (node) => {
        this.networkNodes.add(node)
        return () => {
            this.networkNodes.delete(node)
        }
    }

    // Ends the networks' points fading in: they are then simply there, as the state shows them.
    private settleNetworks() {
        if (this.endingBoard === undefined) return
        const nodes = [...this.networkNodes]
        if (nodes.length > 0) {
            gsap.killTweensOf(nodes)
            gsap.set(nodes, { clearProps: 'opacity' })
        }
        this.endingBoard = undefined
    }

    // The tiles, or the bridge, of the turn a tile or bridge ends.
    private turnOf(
        to: HydratedPonteGameState,
        risen: readonly Tile[],
        built: readonly Bridge[]
    ): Turn {
        const [bridge] = built
        if (bridge !== undefined) return { tiles: [], bridge: bridgeKey(bridge) }
        const color = risen[0]?.color
        const tiles = to.board.tiles.slice(-2).filter((tile) => tile.color === color)
        return { tiles: tiles.map((tile) => tile.square), bridge: undefined }
    }

    // The points the move gained its player, rising from the middle of the island its tile
    // made, or from the crown of its bridge.
    private gainOf(
        view: BoardView,
        from: HydratedPonteGameState,
        to: HydratedPonteGameState,
        playerId: string,
        risen: readonly Tile[],
        built: readonly Bridge[]
    ): Gain | undefined {
        const points = to.standing(playerId).points - from.standing(playerId).points
        if (points <= 0) return undefined
        const { grid, layout } = to.board
        const key = (this.gainCount += 1)
        const [bridge] = built
        if (bridge !== undefined) {
            const [a, b] = bridge.ends.map((end) => grid.squareOf(end))
            const crown = view.at(
                (a.column + b.column) / 2 + 0.5,
                (a.row + b.row) / 2 + 0.5,
                CROWN_HEIGHT
            )
            return { key, points, x: crown.x, y: crown.y - ABOVE_CROWN }
        }
        const [tile] = risen
        if (tile === undefined) return undefined
        const squares = layout.group(grid.indexOf(tile.square)).map((at) => layout.squareAt(at))
        const middle = view.at(
            squares.reduce((sum, square) => sum + square.column, 0) / squares.length + 0.5,
            squares.reduce((sum, square) => sum + square.row, 0) / squares.length + 0.5,
            TILE_HEIGHT
        )
        return { key, points, x: middle.x, y: middle.y }
    }

    // A gain rises and fades as its move plays.
    private raise(key: number, timeline: Timeline, at: number): SVGElement[] {
        const node = this.gainNodes.get(key)
        if (node === undefined) return []
        timeline.fromTo(
            poseOf(node),
            { y: 0 },
            { y: -GAIN.rise, duration: GAIN.duration, ease: 'power1.out' },
            at
        )
        timeline.fromTo(
            node,
            { opacity: 0 },
            {
                keyframes: { opacity: [0, 1, 1, 0], easeEach: 'none' },
                duration: GAIN.duration,
                ease: 'none'
            },
            at
        )
        return [node]
    }

    // A part of a moving tile.
    part(key: string, part: TilePart): Attachment<SVGElement> {
        const name = `${key}-${part}`
        return (node) => {
            this.nodes.set(name, node)
            return () => {
                if (this.nodes.get(name) === node) this.nodes.delete(name)
            }
        }
    }

    // A part of a moving bridge.
    bridgePart(key: string, part: string): Attachment<SVGElement> {
        const name = `${key}-${part}`
        return (node) => {
            this.bridgeNodes.set(name, node)
            return () => {
                if (this.bridgeNodes.get(name) === node) this.bridgeNodes.delete(name)
            }
        }
    }

    private bridgeNodesOf(key: string, prefix: string): SVGElement[] {
        return [...this.bridgeNodes]
            .filter(([name]) => name.startsWith(`${key}-${prefix}`))
            .map(([, node]) => node)
    }

    private nodeOf(key: string, part: TilePart): SVGElement {
        const node = this.nodes.get(`${key}-${part}`)
        if (node === undefined) throw Error(`The ${part} of ${key} is drawn before it moves`)
        return node
    }

    private async onGameStateChange(step: Step) {
        try {
            await this.present(step)
        } catch (error) {
            // Whatever the step had started goes, and the board shows the state as it is.
            this.timeline?.kill()
            this.timeline = undefined
            gsap.killTweensOf([...this.tweened])
            this.tweened.clear()
            this.landMove = undefined
            gsap.ticker.lagSmoothing(GSAP_STALL.threshold, GSAP_STALL.frame)
            this.tiles = this.session.gameState.board.tiles
            this.bridges = this.session.gameState.board.bridges
            this.moving = new Map()
            this.building = new Map()
            this.rippling = new Set()
            this.gains = []
            this.leadGlow = undefined
            this.settleNetworks()
            throw error
        }
    }

    private async present({ kind, to, from, action, animationContext }: Step) {
        this.settleNetworks()
        if (from === undefined || !ANIMATED_KINDS.has(kind)) return
        if (this.session.presentationAbandoned) return
        const shown = this.session.gameState
        const live = action !== undefined && !isQuick(kind, action) ? action : undefined
        const quick = live === undefined

        const before = new Set(from.board.tiles.map(tileKey))
        const after = new Set(to.board.tiles.map(tileKey))
        const risen = to.board.tiles.filter((tile) => !before.has(tileKey(tile)))
        const sunk = from.board.tiles.filter((tile) => !after.has(tileKey(tile)))
        const hadBridges = new Set(from.board.bridges.map(bridgeKey))
        const hasBridges = new Set(to.board.bridges.map(bridgeKey))
        const built = to.board.bridges.filter((bridge) => !hadBridges.has(bridgeKey(bridge)))
        const unbuilt = from.board.bridges.filter((bridge) => !hasBridges.has(bridgeKey(bridge)))
        const moves = risen.length + sunk.length + built.length + unbuilt.length <= JUMP_LIMIT

        // Every tile either board holds, so new ones can rise and old ones sink.
        this.tiles = moves ? [...to.board.tiles, ...sunk] : to.board.tiles
        this.bridges = moves ? [...to.board.bridges, ...unbuilt] : to.board.bridges
        this.building = moves
            ? new Map([
                  ...built.map((bridge) => [bridgeKey(bridge), 'build'] as const),
                  ...unbuilt.map((bridge) => [bridgeKey(bridge), 'unbuild'] as const)
              ])
            : new Map()
        this.moving = moves
            ? new Map([
                  ...risen.map((tile) => [tileKey(tile), 'rise'] as const),
                  ...sunk.map((tile) => [tileKey(tile), 'sink'] as const)
              ])
            : new Map()
        const rising = !quick && moves && risen.length + built.length > 0
        // A bridge dropping in live sends ripples out from its tiles.
        const thudded = rising
            ? built.flatMap((bridge) =>
                  bridge.ends.flatMap((end) => to.board.tiles.filter((tile) => tile.square === end))
              )
            : []
        this.rippling = new Set(thudded.map(tileKey))
        const gain =
            rising && live?.playerId !== undefined
                ? this.gainOf(this.session.view, from, to, live.playerId, risen, built)
                : undefined
        const ends = to.machineState !== MachineState.PlacingSecondTile
        this.gains = gain === undefined ? [] : [gain]
        this.leadGlow = rising && ends ? this.turnOf(to, risen, built) : undefined
        // The networks' points show as the ending move finishes, faded in on its timeline.
        const ending = live !== undefined && from.result === undefined && to.result !== undefined
        if (ending) this.endingBoard = to.board
        if (rising) gsap.ticker.lagSmoothing(STALL.threshold, STALL.frame)
        await tick()
        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(timeline, 0)
        this.timeline = timeline

        const view = this.session.view
        const touched: SVGElement[] = []
        const { grid } = to.board
        if (moves) {
            for (const tile of risen) {
                touched.push(...this.rise(view, tile, grid.squareOf(tile.square), timeline, quick))
            }
            for (const tile of sunk) {
                touched.push(...this.sink(view, tile, grid.squareOf(tile.square), timeline))
            }
            for (const bridge of built) {
                touched.push(...this.dropBridge(view, bridge, timeline, quick ? 1 : 0))
            }
            for (const bridge of unbuilt) {
                touched.push(...this.dropBridge(view, bridge, timeline, -1))
            }
            for (const tile of thudded) {
                this.thud(view, tile, grid.squareOf(tile.square), timeline)
            }
        }
        const gainAt = built.length > 0 ? GAIN.bridge : GAIN.tile
        if (gain !== undefined) touched.push(...this.raise(gain.key, timeline, gainAt))
        const glowing = [...this.glowNodes]
        if (this.leadGlow !== undefined && glowing.length > 0) {
            const glowAt = built.length > 0 ? DROP.fall : GLOW.tileAt
            timeline.fromTo(
                glowing,
                { opacity: 0 },
                { opacity: 1, duration: GLOW.duration, ease: 'power1.out', immediateRender: true },
                glowAt
            )
        }
        const networks = [...this.networkNodes]
        if (ending && live !== undefined && networks.length > 0) {
            const at =
                gain !== undefined && ends
                    ? gainAt + GAIN.duration - NETWORKS.overlap
                    : Math.max(0, landingOf(live.type) - NETWORKS.duration)
            timeline.fromTo(
                networks,
                { opacity: 0 },
                {
                    opacity: 1,
                    duration: NETWORKS.duration,
                    ease: 'power1.out',
                    immediateRender: true,
                    clearProps: 'opacity'
                },
                at
            )
        }

        const land = () => {
            if (this.landMove === land) this.landMove = undefined
            if (this.timeline === timeline) this.timeline = undefined
            if (rising) gsap.ticker.lagSmoothing(GSAP_STALL.threshold, GSAP_STALL.frame)
            this.tweened.clear()
            for (const node of touched) {
                setPose(node, { x: 0, y: 0, scale: 1 })
                gsap.set(node, { clearProps: 'opacity' })
            }
            this.moving = new Map()
            this.building = new Map()
            this.rippling = new Set()
            this.gains = []
            this.leadGlow = undefined
            // A move that ends a turn makes it the last turn; a turn's first tile leaves the one
            // before as it was.
            if (!quick && ends && !this.session.presentationAbandoned) {
                this.reachedTurn = rising
                    ? this.turnOf(to, risen, built)
                    : { tiles: [], bridge: undefined }
            }
            // A switch of view while the move played has already shown another state, which
            // this move's board must not cover.
            if (this.session.gameState !== shown) return
            this.tiles = to.board.tiles
            this.bridges = to.board.bridges
        }
        this.landMove = land
        animationContext.afterAnimations(land)
    }

    // The tile and its water, moved together.
    private waterOf(tile: Tile, square: Square, view: BoardView): TileWater {
        const key = tileKey(tile)
        const part = (name: TilePart) => this.nodeOf(key, name)
        const nodes: WaterNodes = {
            body: part('body'),
            under: part('under'),
            clip: part('clip'),
            fall: part('fall'),
            lip: part('lip'),
            dryStop: part('dry-stop'),
            wetStop: part('wet-stop'),
            foam: part('foam')
        }
        const ripple = new Ripple(view, square, part('crest'), part('trough'))
        const water = new TileWater(view, square, nodes, ripple)
        this.tweened.add(water)
        this.tweened.add(ripple)
        this.tweened.add(nodes.under)
        return water
    }

    // Raises a tile out of the water.
    private rise(
        view: BoardView,
        tile: Tile,
        square: Square,
        timeline: Timeline,
        quick: boolean
    ): SVGElement[] {
        const key = tileKey(tile)
        const water = this.waterOf(tile, square, view)
        const under = this.nodeOf(key, 'under')
        const shadow = this.nodeOf(key, 'shadow')
        const meniscus = this.nodeOf(key, 'meniscus')
        this.tweened.add(shadow)
        this.tweened.add(meniscus)
        const duration = quick ? QUICK : RISE.duration
        // Live times shrunk to fit the quick rise, and when its top breaks the surface.
        const scale = quick ? QUICK / RISE.duration : 1
        const surface = SURFACE * duration
        const after = (at: number) => surface + at * scale
        Object.assign(water, { dry: 0, fall: 0, foam: 1 })
        water.ripple.at = 1
        timeline.fromTo(
            water,
            { h: WATER_LEVEL - RISE.depth },
            { h: TILE_HEIGHT, duration, ease: RISE.ease, immediateRender: true },
            0
        )
        timeline.fromTo(
            water,
            { dry: 0 },
            { dry: 1, duration: FILM.dry * scale, ease: 'power1.in', immediateRender: false },
            after(FILM.start)
        )
        timeline.fromTo(
            water,
            { fall: 0 },
            { fall: 1, duration: duration - surface, ease: 'power1.in', immediateRender: false },
            surface
        )
        if (!quick) {
            timeline.fromTo(
                water,
                { foam: 0 },
                { foam: 1, duration: FOAM.duration, ease: 'power1.out', immediateRender: false },
                after(FOAM.start)
            )
        }
        // A quick ripple runs out as the tile stands; a live one runs until the water settles.
        const rippleAt = quick ? surface : after(RIPPLE.start)
        const cut = quick ? 1 : cutOf(rippleAt)
        water.ripple.cut = cut
        timeline.fromTo(
            water.ripple,
            { at: 0 },
            {
                at: cut,
                duration: quick ? QUICK - rippleAt : RIPPLE.duration * cut,
                ease: 'none',
                immediateRender: false
            },
            rippleAt
        )
        timeline.fromTo(
            under,
            { opacity: 0 },
            { opacity: UNDER.opacity, duration: UNDER.appear * scale, immediateRender: true },
            0
        )
        timeline.to(under, { opacity: 1, duration: duration / 2 }, duration / 2)
        timeline.fromTo(
            shadow,
            { opacity: 0 },
            { opacity: 1, duration, ease: RISE.ease, immediateRender: true },
            0
        )
        timeline.fromTo(
            meniscus,
            { opacity: 0 },
            { opacity: 1, duration: MENISCUS.fade * scale, immediateRender: true },
            MENISCUS.start * scale
        )
        return [under, shadow, meniscus, this.nodeOf(key, 'body')]
    }

    // Sinks a tile back the way it rose, the water closing over its top.
    private sink(view: BoardView, tile: Tile, square: Square, timeline: Timeline): SVGElement[] {
        const key = tileKey(tile)
        const water = this.waterOf(tile, square, view)
        const under = this.nodeOf(key, 'under')
        const shadow = this.nodeOf(key, 'shadow')
        const meniscus = this.nodeOf(key, 'meniscus')
        this.tweened.add(shadow)
        this.tweened.add(meniscus)
        Object.assign(water, { dry: 1, fall: 1, foam: 1 })
        water.ripple.at = 1
        timeline.fromTo(
            water,
            { h: TILE_HEIGHT },
            {
                h: WATER_LEVEL - RISE.depth,
                duration: QUICK,
                ease: 'power1.in',
                immediateRender: true
            },
            0
        )
        timeline.fromTo(
            water,
            { dry: 1 },
            { dry: 0, duration: QUICK * 0.5, ease: 'power1.out', immediateRender: false },
            QUICK * 0.3
        )
        timeline.fromTo(
            water.ripple,
            { at: 0 },
            { at: 1, duration: QUICK, ease: 'none', immediateRender: false },
            0
        )
        timeline.fromTo(
            under,
            { opacity: 1 },
            { opacity: 0, duration: QUICK, ease: 'power1.in' },
            0
        )
        timeline.fromTo(shadow, { opacity: 1 }, { opacity: 0, duration: QUICK }, 0)
        timeline.fromTo(meniscus, { opacity: 1 }, { opacity: 0, duration: QUICK / 2 }, 0)
        return [under, shadow, meniscus, this.nodeOf(key, 'body')]
    }

    // Drops a bridge into place, live (0) or quickly (1), or lifts it off quickly (-1): it
    // shows in the air and falls, gathering speed, its shadow sliding in along the light.
    private dropBridge(
        view: BoardView,
        bridge: Bridge,
        timeline: Timeline,
        way: 0 | 1 | -1
    ): SVGElement[] {
        const key = bridgeKey(bridge)
        const body = this.bridgeNodesOf(key, 'body')
        const shadow = this.bridgeNodesOf(key, 'shadow')
        const tops = this.bridgeNodesOf(key, 'tops-')
        const motion = gsap.timeline({ paused: way !== 0 })
        // Where the light carries the shadow of something DROP.height higher.
        const sun = lightOf(view)
        const k = DROP.height / sun.z
        const origin = view.at(0, 0, 0)
        const cast = view.at(-sun.x * k, -sun.y * k, 0)
        for (const node of body) {
            const pose = poseOf(node)
            this.tweened.add(pose)
            this.tweened.add(node)
            motion.fromTo(
                pose,
                { y: -view.lift(DROP.height) },
                { y: 0, duration: DROP.fall, ease: 'power2.in', immediateRender: true },
                0
            )
            motion.fromTo(
                node,
                { opacity: 0 },
                { opacity: 1, duration: DROP.appear, immediateRender: true },
                0
            )
        }
        for (const node of shadow) {
            const pose = poseOf(node)
            this.tweened.add(pose)
            this.tweened.add(node)
            motion.fromTo(
                pose,
                { x: cast.x - origin.x, y: cast.y - origin.y },
                { x: 0, y: 0, duration: DROP.fall, ease: 'power2.in', immediateRender: true },
                0
            )
            motion.fromTo(
                node,
                { opacity: 0.2 },
                { opacity: 1, duration: DROP.fall, ease: 'power2.in', immediateRender: true },
                0
            )
        }
        // Its shadow on the tiles' tops comes as it lands.
        for (const node of tops) {
            this.tweened.add(node)
            motion.fromTo(
                node,
                { opacity: 0 },
                { opacity: 1, duration: DROP.settle, immediateRender: true },
                DROP.fall - DROP.settle
            )
        }
        if (way === 0) {
            timeline.add(motion, 0)
        } else {
            // Quick, the same motion run through in QUICK, backwards to lift it off.
            this.tweened.add(motion)
            motion.progress(way === 1 ? 0 : 1)
            timeline.fromTo(
                motion,
                { progress: way === 1 ? 0 : 1 },
                { progress: way === 1 ? 1 : 0, duration: QUICK, ease: 'none' },
                0
            )
        }
        return [...body, ...shadow, ...tops]
    }

    // A dropped bridge's weight lands on one of its tiles, and a ripple runs out round it until
    // the water settles.
    private thud(view: BoardView, tile: Tile, square: Square, timeline: Timeline) {
        const key = tileKey(tile)
        const ripple = new Ripple(
            view,
            square,
            this.nodeOf(key, 'crest'),
            this.nodeOf(key, 'trough')
        )
        this.tweened.add(ripple)
        ripple.cut = cutOf(DROP.fall)
        ripple.at = 1
        timeline.fromTo(
            ripple,
            { at: 0 },
            {
                at: ripple.cut,
                duration: RIPPLE.duration * ripple.cut,
                ease: 'none',
                immediateRender: false
            },
            DROP.fall
        )
    }
}
