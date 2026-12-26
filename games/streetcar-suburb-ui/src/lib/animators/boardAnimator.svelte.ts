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
    TOWN,
    type Building,
    type CornerId,
    type EdgeId,
    type House,
    type HydratedStreetcarGameState
} from '@tabletop/streetcar-suburb'
import type { MoveInterrupter, StreetcarGameSession } from '$lib/model/session.svelte.js'
import { CELL } from '$lib/board/view.js'
import { poseOf, REST, setPose } from './svgPose.js'

// A page load, a sync or a switch of view shows the board at rest.
const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

// Seconds, and heights in space widths.
const LIVE = {
    lay: 0.32,
    // In the town a streetcar rides the new stretch as it is laid, a little slower.
    ride: 0.42,
    // A marker on the printed board, a little slower than a lane.
    draw: 0.42,
    lift: 0.38,
    liftHeight: 0.55,
    riseAt: 0.18,
    rise: 0.34,
    stagger: 0.09
}
// The abstract set's new stacks go up a cube at a time once the taken disc is away (a
// stack may stand where it lay), each dropped from `height` and hopping once where it lands, the
// next dropped as it settles; a moment after, the next stack. The discs beside
// a stack flip over to their plain side once it stands, as the players turn them.
const DROP = { at: 0.4, height: 0.6, fall: 0.2, hop: 0.1, hopHeight: 0.05, stagger: 0.14 }
const FLIP = { up: 0.13, down: 0.17, lift: 0.24, hop: 0.1, hopHeight: 0.03 }
// The town goes to work as one job, its parts overlapping. The taken house was only planned: its
// sign is worked loose and pulled up, its posts raising a little dust. As it goes, each lot to be
// built on is paved, its kerb laid round it and asphalt poured, and the signs of the houses it
// settles are pulled up in turn. The block goes up a storey at a time, a floor's slab rising with
// the walls, then the roof goes on; and while it does, those houses are built: a timber frame, then
// walls and roof closing over it, and last a garden and a hedge spreading round it.
const PULL = { shake: 0.14, sway: 0.03, rise: 0.24, height: 0.42 }
const DUST = { swell: 0.4, drift: 0.07, stagger: 0.02, opacity: 0.7 }
// A lot is paved from `at`, or once the sign is off it where the taken house's own lot is built on;
// its walls start `walls` later.
const PAVE = { at: 0.14, cleared: 0.34, lay: 0.4, walls: 0.32, stagger: 0.12 }
const BUILD = { storey: 0.16, pause: 0.03, roof: 0.14 }
// The first house beside a block is framed `ahead` of the block's being finished, or as soon as its
// sign is gone.
const HOME = { sign: 0.06, frame: 0.22, close: 0.26, garden: 0.32, ahead: 0.42, stagger: 0.06 }
// The streetcar fades in as it sets off and away once it has stopped at the stretch's end.
const TRAM = { leave: 0.14 }
// Steps without an action finish within the 0.2 s actionless budget.
const QUICK = 0.18
const MARK_FADE = 0.12
// The motion waits for the board to draw what it moves, but never longer than this.
const DRAW_WAIT = 0.01

type Timeline = gsap.core.Timeline
type Step = TransitionStep<HydratedStreetcarGameState, AnimationContext>

// A stretch of line being laid or taken up, from the corner `from`; `laid` is false while Undo
// takes it up. In the town a streetcar, or a cyclist on a bike path, rides a
// stretch laid by a player's action: its `tram`.
export type Laying = {
    key: string
    playerId: string
    edge: EdgeId
    from: CornerId
    laid: boolean
    tram: boolean
}

export function houseKey(house: House): string {
    return `house-${house.id}`
}

export function buildingKey(building: Building): string {
    return `building-${building.id}`
}

// A piece's shadow, apart from it, in the abstract set; and the parts of a stack going up.
export function shadowKey(key: string): string {
    return `${key}:shadow`
}

export function partKey(key: string, part: 'shadow' | 'base' | 'cube', level: number): string {
    return `${key}:${part}-${level}`
}

// The streetcar or cyclist riding a stretch being laid.
export function tramKey(key: string): string {
    return `${key}:tram`
}

// A building lot's paving being laid, and a planned house's sign, apart from the house built there.
export function pavingKey(key: string): string {
    return `${key}:paving`
}

export function signKey(key: string): string {
    return `${key}:sign`
}

// The puffs of dust where a sign is pulled up.
export const DUST_PUFFS = 4

export function dustKey(key: string, puff: number): string {
    return `${key}:dust-${puff}`
}

function linesOf(state: HydratedStreetcarGameState): ReadonlyMap<string, readonly EdgeId[]> {
    return new Map(state.players.map((player) => [player.playerId, player.lines]))
}

export class BoardAnimator implements MoveInterrupter {
    // What the board draws. A replay plays several actions before the visible state catches up,
    // so each animated action leaves the board as it ended until that state lands.
    houses: readonly House[] = $derived.by(() => this.session.gameState.board.houses)
    buildings: readonly Building[] = $derived.by(() => this.session.gameState.board.buildings)
    lines: ReadonlyMap<string, readonly EdgeId[]> = $derived.by(() =>
        linesOf(this.session.gameState)
    )
    laying: readonly Laying[] = $derived.by(() => {
        void this.session.gameState
        return []
    })
    // Buildings still going up: the houses beside them settle once they stand.
    rising: ReadonlySet<number> = $derived.by(() => {
        void this.session.gameState
        return new Set<number>()
    })
    // The abstract set's stacks going up a cube at a time, drawn in their parts.
    stacking: ReadonlySet<number> = $derived.by(() => {
        void this.session.gameState
        return new Set<number>()
    })
    // The town's lots being cleared of their signs, its blocks going up a storey at a time, and
    // the houses being built, each drawn in its parts.
    clearing: ReadonlySet<number> = $derived.by(() => {
        void this.session.gameState
        return new Set<number>()
    })
    constructing: ReadonlySet<number> = $derived.by(() => {
        void this.session.gameState
        return new Set<number>()
    })
    settling: ReadonlySet<number> = $derived.by(() => {
        void this.session.gameState
        return new Set<number>()
    })

    private readonly nodes = new Map<string, SVGGElement>()
    private readonly layers = new Map<string, (along: number) => void>()
    private readonly stages = new Map<string, (at: number) => void>()
    private readonly markNodes = new Set<SVGElement>()
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private readonly tweened = new Set<object>()
    private landMove: (() => void) | undefined
    private timeline: Timeline | undefined
    private abandoned: HydratedStreetcarGameState | undefined

    constructor(private readonly session: StreetcarGameSession) {}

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

    node(key: string): Attachment<SVGGElement> {
        return (element) => {
            this.nodes.set(key, element)
            return () => {
                if (this.nodes.get(key) === element) this.nodes.delete(key)
            }
        }
    }

    // `pathAt` gives the stretch laid so far, 0 to 1 of the edge, for each of the line's strokes.
    layer(key: string, pathAt: (along: number) => string): Attachment<SVGGElement> {
        return (element) => {
            const draw = (along: number) => {
                const d = pathAt(along)
                for (const path of element.querySelectorAll('path')) path.setAttribute('d', d)
            }
            this.layers.set(key, draw)
            return () => {
                if (this.layers.get(key) === draw) this.layers.delete(key)
            }
        }
    }

    // A piece drawn part way through being made: `drawAt` draws it `at` along, in the piece's own
    // measure (a block's storeys, a house's steps from frame to garden).
    stage(
        key: string,
        drawAt: (element: SVGGElement, at: number) => void
    ): Attachment<SVGGElement> {
        return (element) => {
            const draw = (at: number) => drawAt(element, at)
            this.stages.set(key, draw)
            return () => {
                if (this.stages.get(key) === draw) this.stages.delete(key)
            }
        }
    }

    mark: Attachment<SVGElement> = (element) => {
        this.markNodes.add(element)
        return () => {
            this.markNodes.delete(element)
        }
    }

    private stop(): boolean {
        const land = this.landMove
        if (land === undefined) return false
        this.timeline?.kill()
        gsap.killTweensOf([...this.tweened])
        land()
        return true
    }

    private async onGameStateChange(step: Step) {
        try {
            await this.present(step)
        } catch (error) {
            this.rest(this.session.gameState)
            throw error
        }
    }

    private rest(state: HydratedStreetcarGameState) {
        this.houses = state.board.houses
        this.buildings = state.board.buildings
        this.lines = linesOf(state)
        this.laying = []
        this.rising = new Set()
        this.stacking = new Set()
        this.clearing = new Set()
        this.constructing = new Set()
        this.settling = new Set()
    }

    private async present({ kind, to, from, action, animationContext }: Step) {
        if (from === undefined || !ANIMATED_KINDS.has(kind) || prefersReducedMotion.current) return
        const presenting = this.session.presentingState
        if (presenting !== undefined && presenting === this.abandoned) return
        this.abandoned = undefined
        const shown = this.session.gameState
        const quick = action === undefined
        const abstract = this.session.boardStyle === 'abstract'

        const ids = <T extends { id: number }>(list: readonly T[]) => new Set(list.map((t) => t.id))
        const toHouses = ids(to.board.houses)
        const fromHouses = ids(from.board.houses)
        const toBuildings = ids(to.board.buildings)
        const fromBuildings = ids(from.board.buildings)
        const taken = from.board.houses.filter((house) => !toHouses.has(house.id))
        const returned = to.board.houses.filter((house) => !fromHouses.has(house.id))
        const raised = to.board.buildings.filter((building) => !fromBuildings.has(building.id))
        const razed = from.board.buildings.filter((building) => !toBuildings.has(building.id))
        const laying = this.layingBetween(from, to).map((lay) => ({
            ...lay,
            tram: !abstract && !quick && lay.laid
        }))
        // The town's houses and buildings join the board only once its pictures are decoded; a
        // change that comes before then is shown at rest, as the board first appears.
        const standing = [...taken.map(houseKey), ...razed.map(buildingKey)]
        if (standing.some((key) => !this.nodes.has(key))) return
        if (taken.length + returned.length + raised.length + razed.length + laying.length === 0) {
            return
        }

        // Every house and building of either board stands while the step plays.
        this.houses = [...to.board.houses, ...taken]
        this.buildings = [...to.board.buildings, ...razed]
        const layingEdges = new Set(laying.map((lay) => lay.edge))
        this.lines = new Map(
            from.players.map((player) => [
                player.playerId,
                player.lines.filter((edge) => !layingEdges.has(edge))
            ])
        )
        this.laying = laying
        this.rising = new Set(raised.map((building) => building.id))
        const stacking = abstract && !quick && taken.length > 0
        this.stacking = new Set(stacking ? raised.map((building) => building.id) : [])
        // In the town a taken house's sign is pulled up, to make room for the blocks.
        const developing = !abstract && !quick && taken.length > 0
        const settledBy = developing ? this.settledBy(to, raised) : new Map<number, House[]>()
        this.clearing = new Set(developing ? taken.map((house) => house.id) : [])
        this.constructing = new Set(developing ? raised.map((building) => building.id) : [])
        this.settling = new Set([...settledBy.values()].flat().map((house) => house.id))

        const drawing = performance.now()
        await tick()
        // The context's timelines run from the moment it is made, just before this listener.
        const timeline = gsap.timeline()
        const wait = Math.min(DRAW_WAIT, (performance.now() - drawing) / 1000)
        animationContext.actionTimeline.add(timeline, wait)
        this.timeline = timeline
        const touched = new Set<SVGElement>()

        for (const node of this.markNodes) {
            touched.add(node)
            timeline.to(node, { opacity: 0, duration: MARK_FADE, ease: 'none' }, 0)
        }
        for (const lay of laying) {
            const duration = quick ? QUICK : abstract ? LIVE.draw : lay.tram ? LIVE.ride : LIVE.lay
            this.lay(lay, duration, timeline)
        }
        for (const house of taken) {
            if (developing) this.pullUp(houseKey(house), houseKey(house), 0, timeline, touched)
            else this.lift(houseKey(house), quick, timeline, touched)
        }
        for (const house of returned) this.drop(houseKey(house), timeline, touched)
        if (stacking) {
            this.stackAll(to, raised, timeline, touched)
        } else if (developing) {
            const cleared = new Set(taken.map((house) => house.cell))
            raised.forEach((building, index) => {
                const begins = PAVE.at + index * PAVE.stagger
                const from = cleared.has(building.cell) ? Math.max(PAVE.cleared, begins) : begins
                const done = this.construct(building, from, timeline)
                this.stands(building, done, timeline)
                settledBy.get(building.id)?.forEach((house, k) => {
                    const key = houseKey(house)
                    const wait = k * HOME.stagger
                    const pulled = begins + HOME.sign + wait
                    this.pullUp(signKey(key), key, pulled, timeline, touched)
                    const clear = pulled + PULL.shake + PULL.rise
                    this.settle(key, Math.max(clear, done - HOME.ahead + wait), timeline)
                })
            })
        } else {
            raised.forEach((building, index) =>
                this.raise(building, index, quick || !taken.length, timeline, touched)
            )
        }
        for (const building of razed) this.raze(buildingKey(building), timeline, touched)

        const land = () => {
            if (this.landMove === land) this.landMove = undefined
            if (this.timeline === timeline) this.timeline = undefined
            this.tweened.clear()
            for (const node of touched) {
                setPose(node, REST)
                gsap.set(node, { clearProps: 'opacity' })
            }
            // A switch of view while the step played has already shown another state, which
            // this step's board must not cover.
            if (this.session.gameState !== shown) {
                this.laying = []
                this.rising = new Set()
                this.stacking = new Set()
                this.clearing = new Set()
                this.constructing = new Set()
                this.settling = new Set()
                return
            }
            this.rest(to)
        }
        this.landMove = land
        animationContext.afterAnimations(land)
    }

    // A new stretch is laid from the corner where the player's lines already reach; one taken up
    // goes back towards the lines that stay.
    private layingBetween(
        from: HydratedStreetcarGameState,
        to: HydratedStreetcarGameState
    ): Laying[] {
        return to.players.flatMap((player) => {
            const before = from.getPlayerState(player.playerId).lines
            const after = player.lines
            const reachOf = (lines: readonly EdgeId[]) =>
                new Set(lines.flatMap((edge) => [...TOWN.edgeCorners(edge)]))
            const start = (edge: EdgeId, reach: ReadonlySet<CornerId>): CornerId => {
                const [a, b] = TOWN.edgeCorners(edge)
                return reach.has(b) && !reach.has(a) ? b : a
            }
            const laid = after.filter((edge) => !before.includes(edge))
            const takenUp = before.filter((edge) => !after.includes(edge))
            const kept = reachOf(after)
            const reached = reachOf(before)
            // Two stretches laid in one step run on from each other.
            const laidReach = new Set(reached)
            return [
                ...laid.map((edge): Laying => {
                    const from = start(edge, laidReach)
                    for (const corner of TOWN.edgeCorners(edge)) laidReach.add(corner)
                    return {
                        key: `lay-${edge}`,
                        playerId: player.playerId,
                        edge,
                        from,
                        laid: true,
                        tram: false
                    }
                }),
                ...takenUp.map((edge): Laying => ({
                    key: `lay-${edge}`,
                    playerId: player.playerId,
                    edge,
                    from: start(edge, kept),
                    laid: false,
                    tram: false
                }))
            ]
        })
    }

    private lay(lay: Laying, duration: number, timeline: Timeline) {
        const draw = this.layers.get(lay.key)
        if (draw === undefined) throw Error('A stretch of line is drawn before it is laid')
        // The streetcar joins the board with the town's pieces, once their pictures are decoded;
        // before then the lane is laid alone.
        const ride = lay.tram ? this.stages.get(tramKey(lay.key)) : undefined
        // The lane runs out from under the streetcar, which keeps to its head.
        const progress = this.progress(
            (at) => {
                draw(Math.min(at, 1))
                ride?.(at)
            },
            lay.laid ? 0 : 1
        )
        timeline.fromTo(
            progress,
            { at: lay.laid ? 0 : 1 },
            {
                at: lay.laid ? 1 : 0,
                duration,
                ease: duration === QUICK ? 'power1.out' : 'power2.inOut',
                immediateRender: true
            },
            0
        )
        if (ride !== undefined) {
            // Past 1, the streetcar has stopped and fades away.
            timeline.to(progress, { at: 2, duration: TRAM.leave, ease: 'none' }, duration)
        }
    }

    // A value to tween that draws as it is set.
    private progress(draw: (at: number) => void, start: number): { at: number } {
        let now = start
        const progress = {
            get at() {
                return now
            },
            set at(at: number) {
                now = at
                draw(at)
            }
        }
        this.tweened.add(progress)
        return progress
    }

    private nodeOf(key: string, touched: Set<SVGElement>): SVGGElement {
        const node = this.nodes.get(key)
        if (node === undefined) throw Error(`${key} is drawn before it moves`)
        touched.add(node)
        return node
    }

    // The abstract set's piece's shadow, which stays on the board as the piece moves.
    private fadeShadow(
        key: string,
        from: number,
        to: number,
        at: number,
        duration: number,
        timeline: Timeline,
        touched: Set<SVGElement>,
        // Whether it takes its first opacity at once, rather than when it starts.
        immediate = at === 0
    ) {
        const shadow = this.nodes.get(shadowKey(key))
        if (shadow === undefined) return
        touched.add(shadow)
        this.tweened.add(shadow)
        timeline.fromTo(
            shadow,
            { opacity: from },
            { opacity: to, duration, ease: 'power1.inOut', immediateRender: immediate },
            at
        )
    }

    // A taken house rises off its lot and fades as it goes.
    private lift(key: string, quick: boolean, timeline: Timeline, touched: Set<SVGElement>) {
        const node = this.nodeOf(key, touched)
        const pose = poseOf(node)
        this.tweened.add(pose)
        this.tweened.add(node)
        const time = quick ? QUICK : LIVE.lift
        const height = (quick ? 0.3 : LIVE.liftHeight) * CELL
        timeline.fromTo(
            pose,
            { y: 0, scale: 1 },
            { y: -height, scale: quick ? 1 : 1.08, duration: time, ease: 'power1.out' },
            0
        )
        timeline.fromTo(
            node,
            { opacity: 1 },
            { opacity: 0, duration: time * 0.6, ease: 'power2.in' },
            time * 0.4
        )
        this.fadeShadow(key, 1, 0, 0, time * 0.5, timeline, touched)
    }

    // A house Undo brings back drops onto its lot.
    private drop(key: string, timeline: Timeline, touched: Set<SVGElement>) {
        const node = this.nodeOf(key, touched)
        const pose = poseOf(node)
        this.tweened.add(pose)
        this.tweened.add(node)
        timeline.fromTo(
            pose,
            { y: -0.3 * CELL },
            { y: 0, duration: QUICK, ease: 'power2.in', immediateRender: true },
            0
        )
        timeline.fromTo(
            node,
            { opacity: 0 },
            { opacity: 1, duration: QUICK * 0.5, ease: 'none', immediateRender: true },
            0
        )
        this.fadeShadow(key, 0, 1, 0, QUICK, timeline, touched)
    }

    // A building goes up from its foot once the house is off, the next a moment later; the houses
    // beside it settle as it stands.
    private raise(
        building: Building,
        index: number,
        quick: boolean,
        timeline: Timeline,
        touched: Set<SVGElement>
    ) {
        const node = this.nodeOf(buildingKey(building), touched)
        const pose = poseOf(node)
        this.tweened.add(pose)
        const at = quick ? 0 : LIVE.riseAt + index * LIVE.stagger
        const time = quick ? QUICK : LIVE.rise
        timeline.fromTo(
            pose,
            { stretch: 0 },
            {
                stretch: 1,
                duration: time,
                ease: quick ? 'power1.out' : 'back.out(1.6)',
                immediateRender: true
            },
            at
        )
        this.fadeShadow(buildingKey(building), 0, 1, at, time, timeline, touched, true)
        this.stands(building, at + time * 0.7, timeline)
    }

    // From then the houses beside the building are settled.
    private stands(building: Building, at: number, timeline: Timeline) {
        timeline.call(
            () => {
                const rising = new Set(this.rising)
                rising.delete(building.id)
                this.rising = rising
            },
            undefined,
            at
        )
    }

    // The abstract set's new stacks, a cube at a time; each house a stack settles flips over as
    // the first stack beside it stands.
    private stackAll(
        to: HydratedStreetcarGameState,
        raised: readonly Building[],
        timeline: Timeline,
        touched: Set<SVGElement>
    ) {
        const settledBy = this.settledBy(to, raised)
        raised.forEach((building, index) => {
            const at = this.stack(building, index, timeline, touched)
            for (const house of settledBy.get(building.id) ?? []) {
                this.flip(houseKey(house), at, timeline, touched)
            }
            // The flipped discs show their plain side from the moment they stand edge on.
            this.stands(building, at + FLIP.up, timeline)
        })
    }

    // The houses each new building settles, by the building that does so first. New buildings
    // are finished in the order they are built.
    private settledBy(
        to: HydratedStreetcarGameState,
        raised: readonly Building[]
    ): Map<number, House[]> {
        const fresh = new Set(raised.map((building) => building.id))
        const settled = new Set(
            to.board.buildings
                .filter((building) => !fresh.has(building.id))
                .flatMap((building) => TOWN.neighboursOf(building.cell))
        )
        const houseAt = new Map(to.board.houses.map((house) => [house.cell, house]))
        return new Map(
            raised.map((building) => {
                const houses: House[] = []
                for (const cell of TOWN.neighboursOf(building.cell)) {
                    const house = houseAt.get(cell)
                    if (house === undefined || settled.has(cell)) continue
                    settled.add(cell)
                    houses.push(house)
                }
                return [building.id, houses]
            })
        )
    }

    // Drops each cube of the stack in turn, returning when the last has settled.
    private stack(
        building: Building,
        index: number,
        timeline: Timeline,
        touched: Set<SVGElement>
    ): number {
        const key = buildingKey(building)
        const part = (name: 'shadow' | 'base' | 'cube', level: number) =>
            this.nodeOf(partKey(key, name, level), touched)
        const start = DROP.at + index * DROP.stagger
        const each = DROP.fall + DROP.hop
        for (let level = 0; level < building.height; level++) {
            const at = start + level * each
            const lands = at + DROP.fall
            const settles = lands + DROP.hop
            const cube = part('cube', level)
            const pose = poseOf(cube)
            this.tweened.add(pose)
            this.tweened.add(cube)
            timeline.fromTo(
                cube,
                { opacity: 0 },
                { opacity: 1, duration: DROP.fall * 0.4, ease: 'none', immediateRender: true },
                at
            )
            timeline.fromTo(
                pose,
                { y: -DROP.height * CELL },
                { y: 0, duration: DROP.fall, ease: 'power2.in', immediateRender: true },
                at
            )
            timeline.to(
                pose,
                { y: -DROP.hopHeight * CELL, duration: DROP.hop / 2, ease: 'power1.out' },
                lands
            )
            timeline.to(
                pose,
                { y: 0, duration: DROP.hop / 2, ease: 'power1.in' },
                lands + DROP.hop / 2
            )
            // The stack's shadow grows as the cube comes down.
            const shadow = part('shadow', level + 1)
            this.tweened.add(shadow)
            timeline.fromTo(
                shadow,
                { opacity: 0 },
                { opacity: 1, duration: DROP.fall, ease: 'power1.in', immediateRender: true },
                at
            )
            if (level > 0) {
                const before = part('shadow', level)
                timeline.to(before, { opacity: 0, duration: DROP.fall, ease: 'power1.in' }, at)
                timeline.set(part('base', level), { opacity: 0 }, settles)
            }
            // Once it settles, the stack drawn with it takes its place.
            timeline.set(cube, { opacity: 0 }, settles)
            timeline.set(part('base', level + 1), { opacity: 1 }, settles)
        }
        return start + building.height * each
    }

    // A disc lifts, turns over edge on, and drops back with a little hop, its other side up.
    private flip(key: string, at: number, timeline: Timeline, touched: Set<SVGElement>) {
        const node = this.nodeOf(key, touched)
        const pose = poseOf(node)
        this.tweened.add(pose)
        const down = at + FLIP.up
        const lands = down + FLIP.down
        timeline.fromTo(
            pose,
            { y: 0 },
            { y: -FLIP.lift * CELL, duration: FLIP.up, ease: 'power2.out', immediateRender: false },
            at
        )
        timeline.fromTo(
            pose,
            { stretch: 1 },
            { stretch: 0, duration: FLIP.up, ease: 'power1.in', immediateRender: false },
            at
        )
        timeline.to(pose, { y: 0, duration: FLIP.down, ease: 'power2.in' }, down)
        timeline.to(pose, { stretch: 1, duration: FLIP.down * 0.75, ease: 'power1.out' }, down)
        timeline.to(
            pose,
            { y: -FLIP.hopHeight * CELL, duration: FLIP.hop / 2, ease: 'power1.out' },
            lands
        )
        timeline.to(pose, { y: 0, duration: FLIP.hop / 2, ease: 'power1.in' }, lands + FLIP.hop / 2)
        this.fadeShadow(key, 1, 0.55, at, FLIP.up, timeline, touched)
        this.fadeShadow(key, 0.55, 1, down, FLIP.down, timeline, touched)
    }

    private raze(key: string, timeline: Timeline, touched: Set<SVGElement>) {
        const node = this.nodeOf(key, touched)
        const pose = poseOf(node)
        this.tweened.add(pose)
        timeline.fromTo(pose, { stretch: 1 }, { stretch: 0, duration: QUICK, ease: 'power1.in' }, 0)
        this.fadeShadow(key, 1, 0, 0, QUICK, timeline, touched)
    }

    // A sign is worked loose from side to side, then pulled up and away; `key` is what is drawn,
    // `lot` the house whose lot raises the dust.
    private pullUp(
        key: string,
        lot: string,
        at: number,
        timeline: Timeline,
        touched: Set<SVGElement>
    ) {
        const node = this.nodeOf(key, touched)
        const pose = poseOf(node)
        this.tweened.add(pose)
        this.tweened.add(node)
        const sway = PULL.sway * CELL
        const shakes = [sway, -sway, sway * 0.7, -sway * 0.5, 0]
        shakes.forEach((x, k) => {
            const each = PULL.shake / shakes.length
            timeline.to(pose, { x, duration: each, ease: 'sine.inOut' }, at + k * each)
        })
        const loose = at + PULL.shake
        timeline.to(
            pose,
            { y: -PULL.height * CELL, duration: PULL.rise, ease: 'back.in(1.4)' },
            loose
        )
        timeline.to(
            node,
            { opacity: 0, duration: PULL.rise * 0.4, ease: 'none' },
            loose + PULL.rise * 0.6
        )
        for (let puff = 0; puff < DUST_PUFFS; puff++) {
            const dust = this.nodeOf(dustKey(lot, puff), touched)
            const pose = poseOf(dust)
            this.tweened.add(pose)
            this.tweened.add(dust)
            const rises = loose + PULL.rise * 0.4 + puff * DUST.stagger
            timeline.fromTo(
                pose,
                { scale: 0.5, y: 0 },
                { scale: 1.3, y: -DUST.drift * CELL, duration: DUST.swell, ease: 'power2.out' },
                rises
            )
            timeline.fromTo(
                dust,
                { opacity: 0 },
                { opacity: DUST.opacity, duration: DUST.swell * 0.25, ease: 'power1.out' },
                rises
            )
            timeline.to(
                dust,
                { opacity: 0, duration: DUST.swell * 0.75, ease: 'power1.in' },
                rises + DUST.swell * 0.25
            )
        }
    }

    private stageOf(key: string): { at: number } {
        const draw = this.stages.get(key)
        if (draw === undefined) throw Error(`${key} is drawn before it is made`)
        draw(0)
        return this.progress(draw, 0)
    }

    // A block's lot is paved, then it goes up a storey at a time and its roof goes on; it returns
    // when the block is finished.
    private construct(building: Building, from: number, timeline: Timeline): number {
        const key = buildingKey(building)
        const paving = this.stageOf(pavingKey(key))
        timeline.to(paving, { at: 1, duration: PAVE.lay, ease: 'power1.inOut' }, from)
        const block = this.stageOf(key)
        const start = from + PAVE.walls
        const each = BUILD.storey + BUILD.pause
        for (let level = 0; level < building.height; level++) {
            timeline.to(
                block,
                { at: level + 1, duration: BUILD.storey, ease: 'power1.inOut' },
                start + level * each
            )
        }
        const roof = start + building.height * each
        timeline.to(
            block,
            { at: building.height + 1, duration: BUILD.roof, ease: 'power1.out' },
            roof
        )
        return roof + BUILD.roof
    }

    // A house the town settles is built: framed, closed in, and its garden laid out.
    private settle(key: string, at: number, timeline: Timeline) {
        const home = this.stageOf(key)
        const closes = at + HOME.frame
        const spreads = closes + HOME.close
        timeline.to(home, { at: 1, duration: HOME.frame, ease: 'power1.out' }, at)
        timeline.to(home, { at: 2, duration: HOME.close, ease: 'power1.inOut' }, closes)
        timeline.to(home, { at: 3, duration: HOME.garden, ease: 'power1.out' }, spreads)
    }
}
