import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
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

// The points a move gains rise as "+N" from where it scored, an island's middle or just above a
// bridge's crown, `rise` board units over `duration`: from `tile` into a tile's rise, as it stands clear
// of the water, or `bridge` into a bridge's drop, just before it lands. A turn's first tile's
// points rise on a timeline of their own, like its foam and ripple, so the second tile can follow
// at once; the turn's end plays its points with the move.
export const GAIN = { duration: 0.45, rise: 12, tile: 0.25, bridge: 0.2 }
// The glow of the turn a move ends fades in over `duration` once its last tile stands clear of
// its water, at `tileAt`, or its bridge has landed, on a timeline of its own so the next move
// need not wait for it. It may come while the move's points still rise.
const GLOW = { duration: 0.18, tileAt: 0.5 }
// A bridge's points rise from this far above its crown, in board units, clear of its stones.
const ABOVE_CROWN = 14
// At the end each scoring network's points fade in over `duration`: as the last "+N" fades out
// (its last `overlap`), as the last tile stands or bridge lands, or at once after a pass.
const NETWORKS = { duration: 0.18, overlap: 0.15 }

// A page load, a sync with the server or a switch of view shows the board as it is, unmoved.
const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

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
// spreads and thins, out to `reach` squares. Like the ripple, it runs on after the tile stands.
const FOAM = { start: 0, duration: 0.45, reach: 0.22, opacity: 0.9 }
// Seen through the water, the stone shows this strongly.
const UNDER = { opacity: 0.45, appear: 0.1 }
// A ripple spreading from its foot `reach` squares out, a light crest with a darker trough just
// inside it, rounding out as it goes.
const RIPPLE = { start: 0.08, duration: 0.4, reach: 0.6, crest: 0.6, trough: 0.25 }
// The shine round its foot comes as it stands still.
const MENISCUS = { start: 0.3, fade: 0.2 }
// A step without an action ends within QUICK: Undo sinks the tile back the way it came.
const QUICK = 0.18
// A phone can take a few hundred milliseconds to draw the frame a new tile first shows in, and
// GSAP's clock jumps over any stall shorter than half a second, skipping the rise. While a move
// raises a tile, a stall longer than STALL counts as one ordinary frame instead, so the rise runs
// late but whole. GSAP cannot report its setting, so its default is put back as the move lands;
// steps without an action keep the default and their time limit.
const STALL = { threshold: 100, frame: 33 }
const GSAP_STALL = { threshold: 500, frame: 33 }
// The motion waits for the board to draw what it moves, but never longer than this.
const DRAW_WAIT = 0.01
// A step that raises or sinks more tiles than this, such as a history jump, shows them at once.
const JUMP_LIMIT = 4

type Timeline = gsap.core.Timeline
type Step = TransitionStep<HydratedPonteGameState, AnimationContext>
export type TileMotion = 'rise' | 'sink'
// Points a move gained, shown rising at `x`, `y` on the board.
export type Gain = { key: number; points: number; x: number; y: number }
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
    crest: SVGElement
    trough: SVGElement
}

// A moving tile and the water round it, written to their nodes as each value is set, so a seek
// leaves them where its time says. `h` is how high its top stands above the lagoon's bed, in
// squares; the rest run from 0 to 1.
class TileWater {
    private height = TILE_HEIGHT
    private dried = 1
    private fallen = 1
    private foamed = 1
    private rippled = 1

    constructor(
        private readonly view: BoardView,
        private readonly square: Square,
        private readonly nodes: WaterNodes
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

    // How far the ripple has spread.
    get ripple() {
        return this.rippled
    }

    set ripple(p: number) {
        this.rippled = p
        const { crest, trough } = this.nodes
        const by = 0.03 + RIPPLE.reach * p
        const fade = p >= 1 ? 0 : 1 - p
        crest.setAttribute('d', waterRing(this.view, this.square, by))
        crest.setAttribute('opacity', `${RIPPLE.crest * fade ** 1.5}`)
        trough.setAttribute('d', waterRing(this.view, this.square, Math.max(0.005, by - 0.04)))
        trough.setAttribute('opacity', `${RIPPLE.trough * fade}`)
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

export class BoardAnimator implements MoveInterrupter {
    // What the board draws. A replay plays several actions before the visible state catches
    // up, so each animated action leaves the board as it ended until that state lands.
    tiles: Tile[] = $derived.by(() => this.session.gameState.board.tiles)
    bridges: Bridge[] = $derived.by(() => this.session.gameState.board.bridges)
    // The tiles rising or sinking, each drawn in parts while it moves.
    moving: ReadonlyMap<number, TileMotion> = $state.raw(new Map())
    // The bridges dropping in or lifting off.
    building: ReadonlyMap<number, 'build' | 'unbuild'> = $state.raw(new Map())
    // The tiles whose foam and ripple still spread after their move has landed.
    settling: ReadonlySet<number> = $state.raw(new Set())
    // The points moves have just gained, rising over the board.
    gains: readonly Gain[] = $state.raw([])
    // The turn a tile or bridge ends: its tiles, or its bridge, whose glow fades in as the move
    // plays. Shown as the game opens, or by Undo or history, the glow is simply there.
    leadGlow: { tiles: readonly string[]; bridge: number | undefined } | undefined =
        $state.raw(undefined)
    // The last finished turn as the last step left it, which the board glows until a state is
    // published: in a replay of several actions the published state stays as it was until the
    // last has played.
    reachedTurn: { tiles: readonly string[]; bridge: number | undefined } | undefined =
        $state.raw(undefined)
    // The board the game ended on, whose networks show their points while the ending move
    // plays, ahead of the state.
    endingBoard: HydratedPonteBoard | undefined = $state.raw(undefined)

    private readonly nodes = new Map<string, SVGElement>()
    private readonly bridgeNodes = new Map<string, SVGElement>()
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private readonly tweened = new Set<object>()
    private landMove: (() => void) | undefined
    private timeline: Timeline | undefined
    // The foam and ripple round each settling tile, on timelines of their own so the next move
    // need not wait for them.
    private readonly tails = new Map<number, Timeline>()
    // The view the settling water is laid out in, and the tiles the move playing raises.
    private tailView: string | undefined
    private moveTails: readonly number[] = []
    // Each rising gain's node, and the timelines of those rising on after their move.
    private readonly gainNodes = new Map<number, SVGElement>()
    private readonly gainTails = new Map<number, Timeline>()
    private readonly glowNodes = new Set<SVGElement>()
    private readonly networkNodes = new Set<SVGElement>()
    // The fade of a turn's glow, which runs on after its move has landed.
    private glowFade: Timeline | undefined
    private gainCount = 0
    // The state of a presentation a switch of view left behind.
    private abandoned: HydratedPonteGameState | undefined

    constructor(private readonly session: PonteGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        this.session.moveInterrupter = this
        const stopHearing = this.session.onPublish(({ intent }) => {
            this.reachedTurn = undefined
            // The published state shows the networks the ending move showed ahead of it. A
            // silent history swap reaches no step, so whatever runs on after a move, its "+N",
            // water and glow, goes with the position it played on.
            if (intent === 'silent') this.interrupt()
            else this.settleNetworks()
        })
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            stopHearing()
            if (this.session.moveInterrupter === this) this.session.moveInterrupter = undefined
            this.interrupt()
        }
    }

    interrupt() {
        this.settle([...this.tails.keys()])
        this.finishGlow()
        this.settleNetworks()
        this.dropGains([...this.gainTails.keys()])
        this.stop()
    }

    abandon() {
        if (this.stop()) this.abandoned = this.session.presentingState
    }

    private stop(): boolean {
        const land = this.landMove
        if (land === undefined) return false
        this.settle(this.moveTails)
        this.timeline?.kill()
        gsap.killTweensOf([...this.tweened])
        land()
        return true
    }

    // What the board's view is made from, besides the board's size.
    private viewKey(): string {
        const { flat, turns } = this.session
        return `${flat} ${turns}`
    }

    // Whether the water round a tile is drawn: while it moves, and while its water settles.
    wet(id: number): boolean {
        return this.moving.has(id) || this.settling.has(id)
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
        const nodes = [...this.networkNodes]
        gsap.killTweensOf(nodes)
        gsap.set(nodes, { clearProps: 'opacity' })
        this.endingBoard = undefined
    }

    // Ends a turn's glow fading in: the glow is then simply there.
    private finishGlow() {
        if (this.glowFade === undefined) return
        this.glowFade.kill()
        gsap.set([...this.glowNodes], { clearProps: 'opacity' })
        this.glowFade = undefined
        this.leadGlow = undefined
    }

    // Stops these gains rising and takes them off the board.
    private dropGains(keys: readonly number[]) {
        if (keys.length === 0) return
        for (const key of keys) {
            this.gainTails.get(key)?.kill()
            this.gainTails.delete(key)
        }
        this.gains = this.gains.filter((gain) => !keys.includes(gain.key))
    }

    // The tiles, or the bridge, of the turn a tile or bridge ends.
    private turnOf(
        to: HydratedPonteGameState,
        risen: readonly Tile[],
        built: readonly Bridge[]
    ): { tiles: readonly string[]; bridge: number | undefined } {
        const [bridge] = built
        if (bridge !== undefined) return { tiles: [], bridge: bridge.id }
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

    // Stops the water settling round these tiles.
    private settle(ids: readonly number[]) {
        if (ids.length === 0) return
        for (const id of ids) {
            this.tails.get(id)?.kill()
            this.tails.delete(id)
        }
        this.settling = new Set([...this.settling].filter((id) => !ids.includes(id)))
    }

    // The timeline for the water settling round a rising tile, started with the rise.
    private tailOf(id: number, timeline: Timeline): Timeline {
        const tail = gsap.timeline({ paused: true, onComplete: () => this.settle([id]) })
        timeline.call(() => void tail.play(), undefined, 0)
        this.tails.set(id, tail)
        this.settling = new Set([...this.settling, id])
        return tail
    }

    // A part of a moving tile.
    part(id: number, part: TilePart): Attachment<SVGElement> {
        const key = `${id}-${part}`
        return (node) => {
            this.nodes.set(key, node)
            return () => {
                if (this.nodes.get(key) === node) this.nodes.delete(key)
            }
        }
    }

    // A part of a moving bridge.
    bridgePart(id: number, part: string): Attachment<SVGElement> {
        const key = `${id}-${part}`
        return (node) => {
            this.bridgeNodes.set(key, node)
            return () => {
                if (this.bridgeNodes.get(key) === node) this.bridgeNodes.delete(key)
            }
        }
    }

    private bridgeNodesOf(id: number, prefix: string): SVGElement[] {
        return [...this.bridgeNodes]
            .filter(([key]) => key.startsWith(`${id}-${prefix}`))
            .map(([, node]) => node)
    }

    private nodeOf(id: number, part: TilePart): SVGElement {
        const node = this.nodes.get(`${id}-${part}`)
        if (node === undefined) throw Error(`The ${part} of tile ${id} is drawn before it moves`)
        return node
    }

    private async onGameStateChange(step: Step) {
        try {
            await this.present(step)
        } catch (error) {
            gsap.ticker.lagSmoothing(GSAP_STALL.threshold, GSAP_STALL.frame)
            this.settle([...this.tails.keys()])
            this.tiles = this.session.gameState.board.tiles
            this.bridges = this.session.gameState.board.bridges
            this.moving = new Map()
            this.building = new Map()
            this.dropGains(this.gains.map((gain) => gain.key))
            this.finishGlow()
            this.leadGlow = undefined
            throw error
        }
    }

    private async present({ kind, to, from, action, animationContext }: Step) {
        this.settleNetworks()
        // The water still settling round a tile goes with the tile, or with the view it is laid
        // out in; another player's view of the same board keeps it.
        const after = new Set(to.board.tiles.map((tile) => tile.id))
        const changed = this.viewKey() !== this.tailView
        this.settle([...this.tails.keys()].filter((id) => changed || !after.has(id)))
        // Points still rising after their move go with Undo, history and a change of view, and
        // a glow still fading in is simply there.
        if (changed || (kind !== 'view-switch' && action === undefined)) {
            this.dropGains([...this.gainTails.keys()])
            this.finishGlow()
        }
        if (from === undefined || !ANIMATED_KINDS.has(kind)) return
        const presenting = this.session.presentingState
        if (presenting !== undefined && presenting === this.abandoned) return
        this.abandoned = undefined
        const shown = this.session.gameState
        const quick = action === undefined

        const before = new Set(from.board.tiles.map((tile) => tile.id))
        const risen = to.board.tiles.filter((tile) => !before.has(tile.id))
        const sunk = from.board.tiles.filter((tile) => !after.has(tile.id))
        const bridgeKey = (bridge: Bridge) => `${bridge.id} ${bridge.ends.join(' ')}`
        const hadBridges = new Set(from.board.bridges.map(bridgeKey))
        const hasBridges = new Set(to.board.bridges.map(bridgeKey))
        const built = to.board.bridges.filter((bridge) => !hadBridges.has(bridgeKey(bridge)))
        const unbuilt = from.board.bridges.filter((bridge) => !hasBridges.has(bridgeKey(bridge)))
        const moves = risen.length + sunk.length + built.length + unbuilt.length <= JUMP_LIMIT
        if (!moves) this.settle([...this.tails.keys()])

        // Every tile either board holds, so new ones can rise and old ones sink.
        this.tiles = moves ? [...to.board.tiles, ...sunk] : to.board.tiles
        this.bridges = moves ? [...to.board.bridges, ...unbuilt] : to.board.bridges
        this.building = moves
            ? new Map([
                  ...built.map((bridge) => [bridge.id, 'build'] as const),
                  ...unbuilt.map((bridge) => [bridge.id, 'unbuild'] as const)
              ])
            : new Map()
        this.moving = moves
            ? new Map([
                  ...risen.map((tile) => [tile.id, 'rise'] as const),
                  ...sunk.map((tile) => [tile.id, 'sink'] as const)
              ])
            : new Map()
        const rising = !quick && moves && risen.length + built.length > 0
        const gain =
            rising && action?.playerId !== undefined
                ? this.gainOf(this.session.view, from, to, action.playerId, risen, built)
                : undefined
        const ends = to.machineState !== MachineState.PlacingSecondTile
        this.gains = [
            ...this.gains.filter((other) => this.gainTails.has(other.key)),
            ...(gain === undefined ? [] : [gain])
        ]
        // The glow of the turn the move ends has faded in by the time it lands.
        this.finishGlow()
        this.leadGlow = rising && ends ? this.turnOf(to, risen, built) : undefined
        if (rising) gsap.ticker.lagSmoothing(STALL.threshold, STALL.frame)
        const drawing = performance.now()
        await tick()
        // The context's timelines run from the moment it is made, just before this listener.
        const timeline = gsap.timeline()
        const wait = Math.min(DRAW_WAIT, (performance.now() - drawing) / 1000)
        animationContext.actionTimeline.add(timeline, wait)
        this.timeline = timeline

        const view = this.session.view
        this.moveTails = rising ? risen.map((tile) => tile.id) : []
        if (rising) this.tailView = this.viewKey()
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
                touched.push(...this.dropBridge(view, bridge, to, timeline, quick ? 1 : 0))
            }
            for (const bridge of unbuilt) {
                touched.push(...this.dropBridge(view, bridge, from, timeline, -1))
            }
        }
        const gainAt = built.length > 0 ? GAIN.bridge : GAIN.tile
        if (gain !== undefined && ends) {
            touched.push(...this.raise(gain.key, timeline, gainAt))
        } else if (gain !== undefined) {
            // The turn's first tile: its points rise on after it stands.
            const key = gain.key
            const tail = gsap.timeline({ paused: true, onComplete: () => this.dropGains([key]) })
            this.raise(key, tail, 0)
            this.gainTails.set(key, tail)
            timeline.call(() => void tail.play(), undefined, gainAt)
        }
        if (this.leadGlow !== undefined) {
            const fade = gsap.timeline({
                paused: true,
                // The glow stays the move's until it lands, when the board shows it as the
                // last turn's.
                onComplete: () => {
                    if (this.glowFade !== fade) return
                    this.glowFade = undefined
                    if (this.timeline !== timeline) this.leadGlow = undefined
                }
            })
            for (const node of this.glowNodes) {
                fade.fromTo(
                    node,
                    { opacity: 0 },
                    { opacity: 1, duration: GLOW.duration, ease: 'power1.out' },
                    0
                )
            }
            this.glowFade = fade
            const glowAt = built.length > 0 ? DROP.fall : GLOW.tileAt
            timeline.call(() => void fade.play(), undefined, glowAt)
        }

        if (!quick && from.result === undefined && to.result !== undefined) {
            // The networks' points fade in as the ending move finishes.
            const at =
                gain !== undefined && ends
                    ? gainAt + GAIN.duration - NETWORKS.overlap
                    : Math.max(0, landingOf(action.type) - NETWORKS.duration)
            if (at === 0) timeline.to({}, { duration: NETWORKS.duration }, 0)
            timeline.call(
                () => {
                    if (this.timeline !== timeline) return
                    this.endingBoard = to.board
                    void tick().then(() => {
                        timeline.fromTo(
                            [...this.networkNodes],
                            { opacity: 0 },
                            {
                                opacity: 1,
                                duration: NETWORKS.duration,
                                ease: 'power1.out',
                                clearProps: 'opacity'
                            },
                            Math.max(0, timeline.time())
                        )
                    })
                },
                undefined,
                at
            )
        }

        const land = () => {
            if (this.landMove === land) {
                this.landMove = undefined
                this.moveTails = []
            }
            if (this.timeline === timeline) this.timeline = undefined
            if (rising) gsap.ticker.lagSmoothing(GSAP_STALL.threshold, GSAP_STALL.frame)
            this.tweened.clear()
            for (const node of touched) {
                setPose(node, { x: 0, y: 0, scale: 1 })
                gsap.set(node, { clearProps: 'opacity' })
            }
            this.moving = new Map()
            this.building = new Map()
            // A move that ends a turn makes it the last turn; a turn's first tile leaves the one
            // before as it was.
            if (!quick && ends) {
                this.reachedTurn = rising
                    ? this.turnOf(to, risen, built)
                    : { tiles: [], bridge: undefined }
            }
            // A turn's glow fades in on after the move lands, unless it was cut short before it
            // started.
            if (this.glowFade === undefined) this.leadGlow = undefined
            else if (this.glowFade.paused()) this.finishGlow()
            // Points cut short before they started rising go with their move.
            const played = this.gains.filter(
                (other) => this.gainTails.get(other.key)?.isActive() ?? false
            )
            this.dropGains(
                this.gains.filter((other) => !played.includes(other)).map((other) => other.key)
            )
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
        const part = (name: TilePart) => this.nodeOf(tile.id, name)
        const nodes: WaterNodes = {
            body: part('body'),
            under: part('under'),
            clip: part('clip'),
            fall: part('fall'),
            lip: part('lip'),
            dryStop: part('dry-stop'),
            wetStop: part('wet-stop'),
            foam: part('foam'),
            crest: part('crest'),
            trough: part('trough')
        }
        const water = new TileWater(view, square, nodes)
        this.tweened.add(water)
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
        const water = this.waterOf(tile, square, view)
        const under = this.nodeOf(tile.id, 'under')
        const shadow = this.nodeOf(tile.id, 'shadow')
        const meniscus = this.nodeOf(tile.id, 'meniscus')
        this.tweened.add(shadow)
        this.tweened.add(meniscus)
        const duration = quick ? QUICK : RISE.duration
        // Live times shrunk to fit the quick rise, and when its top breaks the surface.
        const scale = quick ? QUICK / RISE.duration : 1
        const surface = SURFACE * duration
        const after = (at: number) => surface + at * scale
        // A live rise's foam and ripple run on after the move lands.
        const tail = quick ? timeline : this.tailOf(tile.id, timeline)
        Object.assign(water, { dry: 0, fall: 0, foam: 1, ripple: 1 })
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
            tail.fromTo(
                water,
                { foam: 0 },
                { foam: 1, duration: FOAM.duration, ease: 'power1.out', immediateRender: false },
                after(FOAM.start)
            )
        }
        const rippleAt = quick ? surface : after(RIPPLE.start)
        tail.fromTo(
            water,
            { ripple: 0 },
            {
                ripple: 1,
                duration: quick ? QUICK - rippleAt : RIPPLE.duration,
                ease: 'power1.out',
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
        return [under, shadow, meniscus, this.nodeOf(tile.id, 'body')]
    }

    // Sinks a tile back the way it rose, the water closing over its top.
    private sink(view: BoardView, tile: Tile, square: Square, timeline: Timeline): SVGElement[] {
        const water = this.waterOf(tile, square, view)
        const under = this.nodeOf(tile.id, 'under')
        const shadow = this.nodeOf(tile.id, 'shadow')
        const meniscus = this.nodeOf(tile.id, 'meniscus')
        this.tweened.add(shadow)
        this.tweened.add(meniscus)
        Object.assign(water, { dry: 1, fall: 1, foam: 1, ripple: 1 })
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
            water,
            { ripple: 0 },
            { ripple: 1, duration: QUICK, ease: 'power1.out', immediateRender: false },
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
        return [under, shadow, meniscus, this.nodeOf(tile.id, 'body')]
    }

    // Drops a bridge into place, live (0) or quickly (1), or lifts it off quickly (-1): it
    // shows in the air and falls, gathering speed, its shadow sliding in along the light.
    private dropBridge(
        view: BoardView,
        bridge: Bridge,
        state: HydratedPonteGameState,
        timeline: Timeline,
        way: 0 | 1 | -1
    ): SVGElement[] {
        const id = bridge.id
        const body = this.bridgeNodesOf(id, 'body')
        const shadow = this.bridgeNodesOf(id, 'shadow')
        const tops = this.bridgeNodesOf(id, 'tops-')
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
            this.thud(view, bridge, state, timeline)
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

    // A dropped bridge's weight lands on its tiles, and a ripple runs out round each, on after
    // the move lands.
    private thud(
        view: BoardView,
        bridge: Bridge,
        state: HydratedPonteGameState,
        timeline: Timeline
    ) {
        const grid = state.board.grid
        for (const end of bridge.ends) {
            const tile = state.board.tiles.find((t) => t.square === end)
            if (tile === undefined) continue
            const square = grid.squareOf(end)
            this.settle([tile.id])
            const tail = this.tailOf(tile.id, timeline)
            this.moveTails = [...this.moveTails, tile.id]
            const ripple = { p: 0 }
            tail.fromTo(
                ripple,
                { p: 0 },
                {
                    p: 1,
                    duration: RIPPLE.duration,
                    ease: 'power1.out',
                    immediateRender: false,
                    onUpdate: () => {
                        const crest = this.nodes.get(`${tile.id}-crest`)
                        const trough = this.nodes.get(`${tile.id}-trough`)
                        if (crest === undefined || trough === undefined) return
                        const p = ripple.p
                        const by = 0.03 + RIPPLE.reach * p
                        const fade = p >= 1 ? 0 : 1 - p
                        crest.setAttribute('d', waterRing(view, square, by))
                        crest.setAttribute('opacity', `${RIPPLE.crest * fade ** 1.5}`)
                        trough.setAttribute(
                            'd',
                            waterRing(view, square, Math.max(0.005, by - 0.04))
                        )
                        trough.setAttribute('opacity', `${RIPPLE.trough * fade}`)
                    }
                },
                DROP.fall
            )
        }
    }
}
