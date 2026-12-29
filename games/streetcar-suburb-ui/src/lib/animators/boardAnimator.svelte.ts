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
import { rideAlong, type Ride } from '$lib/board/ride.js'
import {
    homeTime,
    SIGN_DUST,
    TOWER_DUST,
    TOWER_LANDS,
    towerRoofed,
    towerTime,
    type Puff
} from '$lib/board/construction.js'
import { CUBE_DROP, PYRAMID_TIME } from '$lib/board/pyramid.js'
import { CASTER } from '$lib/board/townSizes.js'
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
    // A marker on the printed board, a little slower than a lane.
    draw: 0.42,
    lift: 0.38,
    liftHeight: 0.55,
    riseAt: 0.18,
    rise: 0.34,
    stagger: 0.09
}
// The abstract set's new stacks go up a cube at a time once the taken disc is away (a
// stack may stand where it lay), each dropped and hopping once where it lands, the next dropped as
// it settles; a moment after, the next stack. The discs beside
// a stack flip over to their plain side once it stands, as the players turn them.
const DROP = { ...CUBE_DROP, at: 0.4, stagger: 0.14 }
const FLIP = { up: 0.13, down: 0.17, lift: 0.24, hop: 0.1, hopHeight: 0.03 }
// The town goes to work as one job, its parts overlapping. The taken house was only planned: its
// sign is worked loose and pulled up off its shadow, its posts raising a little dust, and so in turn
// are the signs of the houses the new towers settle. Each tower is put together a storey at a time,
// and those houses beside it, as `board/construction.ts` has them.
const PULL = { shake: 0.14, sway: 0.03, rise: 0.26, height: 0.5 }
const DUST = { swell: 0.12, go: 0.2, rise: 0.05, stagger: 0.015 }
// A tower starts at `at`, or once the sign is off its lot where the taken house stood there.
const BUILD = { at: 0.16, cleared: 0.42, stagger: 0.12 }
// The first house beside a tower is begun `ahead` of the tower's roof being on, or as soon as its
// sign is gone.
const HOME = { sign: 0.06, ahead: 0.42, stagger: 0.06 }
// In the town a streetcar or a cyclist rides the new stretch as it is laid, at so many space widths
// a second.
const RIDE = { speed: 1.35, leave: 0.16 }
// Steps without an action finish within the 0.2 s actionless budget.
const QUICK = 0.18
const MARK_FADE = 0.12
// The motion waits for the board to draw what it moves, but never longer than this.
const DRAW_WAIT = 0.01

type Timeline = gsap.core.Timeline
type Step = TransitionStep<HydratedStreetcarGameState, AnimationContext>

// A stretch of line being laid or taken up, from the corner `from`; `laid` is false while Undo
// takes it up. In the town a streetcar, or a cyclist on a bike path, rides a stretch laid by a
// player's action, in from `behind`, the player's stretch before it.
export type Laying = {
    key: string
    playerId: string
    edge: EdgeId
    from: CornerId
    laid: boolean
    behind: EdgeId | undefined
    ride: Ride | undefined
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

// The streetcar or cyclist riding a stretch being laid, on one leg of its ride.
export function riderKey(key: string, leg: number): string {
    return `${key}:rider-${leg}`
}

// A lot's colour on the ground while its house may be taken.
export function zoneKey(key: string): string {
    return `${key}:zone`
}

// A planned house's sign, apart from the house built there.
export function signKey(key: string): string {
    return `${key}:sign`
}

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
    // The town's lots being cleared of their signs, its towers going up a storey at a time, and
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

    private readonly nodes = new Map<string, SVGGraphicsElement>()
    private readonly layers = new Map<string, Set<(along: number) => void>>()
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

    node(key: string): Attachment<SVGGraphicsElement> {
        return (element) => {
            this.nodes.set(key, element)
            return () => {
                if (this.nodes.get(key) === element) this.nodes.delete(key)
            }
        }
    }

    // `pathAt` gives the stretch laid so far, 0 to 1 of the edge, for each of the line's strokes. A
    // stretch may be drawn in several places: on its street, and over the buildings before it.
    layer(key: string, pathAt: (along: number) => string): Attachment<SVGGElement> {
        return (element) => {
            const draw = (along: number) => {
                const d = pathAt(along)
                for (const path of element.querySelectorAll('path')) path.setAttribute('d', d)
            }
            const draws = this.layers.get(key) ?? new Set()
            this.layers.set(key, draws.add(draw))
            return () => {
                draws.delete(draw)
                if (draws.size === 0 && this.layers.get(key) === draws) this.layers.delete(key)
            }
        }
    }

    // A piece drawn part way through being made: `drawAt` draws it `at` along, in the piece's own
    // measure (the seconds into the building of a tower or a house).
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
            ride:
                !abstract && !quick && lay.laid
                    ? rideAlong(lay.edge, lay.from, lay.behind)
                    : undefined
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
        // In the town a taken house's sign is pulled up, to make room for the towers.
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
            const duration = quick ? QUICK : abstract ? LIVE.draw : LIVE.lay
            if (lay.ride === undefined) this.lay(lay, duration, timeline)
            else this.ride(lay.key, lay.ride, timeline)
        }
        for (const house of taken) {
            if (developing) this.pullUp(houseKey(house), 0, timeline, touched)
            else this.lift(houseKey(house), quick, timeline, touched)
        }
        for (const house of returned) this.drop(houseKey(house), timeline, touched)
        if (stacking) {
            this.stackAll(to, raised, timeline, touched)
        } else if (developing) {
            const cleared = new Set(taken.map((house) => house.cell))
            raised.forEach((building, index) => {
                const begins = BUILD.at + index * BUILD.stagger
                const from = cleared.has(building.cell) ? Math.max(BUILD.cleared, begins) : begins
                const done = this.construct(building, from, timeline, touched)
                this.stands(building, done, timeline)
                settledBy.get(building.id)?.forEach((house, k) => {
                    const key = houseKey(house)
                    const wait = k * HOME.stagger
                    const pulled = begins + HOME.sign + wait
                    this.pullUp(key, pulled, timeline, touched)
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
                    // The last the player laid there, before this one.
                    const behind = [...before, ...laid.slice(0, laid.indexOf(edge))].findLast(
                        (other) => TOWN.edgeCorners(other).includes(from)
                    )
                    for (const corner of TOWN.edgeCorners(edge)) laidReach.add(corner)
                    return {
                        key: `lay-${edge}`,
                        playerId: player.playerId,
                        edge,
                        from,
                        laid: true,
                        behind,
                        ride: undefined
                    }
                }),
                ...takenUp.map((edge): Laying => ({
                    key: `lay-${edge}`,
                    playerId: player.playerId,
                    edge,
                    from: start(edge, kept),
                    laid: false,
                    behind: undefined,
                    ride: undefined
                }))
            ]
        })
    }

    private lay(lay: Laying, duration: number, timeline: Timeline) {
        const progress = this.progress(this.stretchOf(lay.key), lay.laid ? 0 : 1)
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
    }

    // The stretch is laid under the front of the streetcar or cyclist riding it.
    private ride(key: string, ride: Ride, timeline: Timeline) {
        const draw = this.stretchOf(key)
        // The rider joins the board with the town's pieces, once their pictures are decoded; before
        // then the lane is laid alone.
        const riders = ride.legs.flatMap((_, leg) => this.stages.get(riderKey(key, leg)) ?? [])
        const progress = this.progress((distance) => {
            draw(ride.laid(distance))
            for (const rider of riders) rider(distance)
        }, 0)
        const duration = ride.length / RIDE.speed
        timeline.fromTo(
            progress,
            { at: 0 },
            { at: ride.length, duration, ease: 'sine.out', immediateRender: true },
            0
        )
        // Past its end, the rider has stopped and fades away.
        timeline.to(progress, { at: ride.length + 1, duration: RIDE.leave, ease: 'none' }, duration)
    }

    private stretchOf(key: string): (along: number) => void {
        const draws = this.layers.get(key)
        if (draws === undefined) throw Error('A stretch of line is drawn before it is laid')
        return (along) => {
            for (const draw of draws) draw(along)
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

    private nodeOf(key: string, touched: Set<SVGElement>): SVGGraphicsElement {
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
        if (this.session.inPyramid(building)) {
            const up = { at: PYRAMID_TIME, duration: PYRAMID_TIME, ease: 'none' }
            timeline.to(this.stageOf(key), up, start)
            return start + PYRAMID_TIME
        }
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

    // The sign on the lot of the house `lot` is worked loose from side to side, then pulled up and
    // away.
    private pullUp(lot: string, at: number, timeline: Timeline, touched: Set<SVGElement>) {
        const key = signKey(lot)
        const node = this.nodeOf(key, touched)
        const pose = poseOf(node)
        const shadow = this.nodeOf(shadowKey(key), touched)
        const cast = poseOf(shadow)
        for (const part of [pose, node, cast, shadow]) this.tweened.add(part)
        const sway = PULL.sway * CELL
        const shakes = [sway, -sway, sway * 0.7, -sway * 0.5, 0]
        shakes.forEach((x, k) => {
            const each = PULL.shake / shakes.length
            timeline.to(pose, { x, duration: each, ease: 'sine.inOut' }, at + k * each)
        })
        const loose = at + PULL.shake
        const up = { duration: PULL.rise, ease: 'back.in(1.4)' }
        timeline.to(pose, { y: -PULL.height * CELL, ...up }, loose)
        // Its shadow stays on the ground, going from under it as it rises, away from the sun.
        const run = (PULL.height / CASTER.z) * CELL
        timeline.to(
            cast,
            { x: -CASTER.x * run, y: CASTER.y * run * this.session.view.tilt, ...up },
            loose
        )
        const fade = { opacity: 0, duration: PULL.rise * 0.4, ease: 'none' }
        timeline.to([node, shadow], fade, loose + PULL.rise * 0.6)
        const zone = this.nodeOf(zoneKey(lot), touched)
        this.tweened.add(zone)
        timeline.to(zone, { opacity: 0, duration: PULL.rise, ease: 'power1.inOut' }, loose)
        this.raiseDust(lot, SIGN_DUST, loose + PULL.rise * 0.45, timeline, touched)
    }

    // Puffs of dust swell up, drift off and shrink away.
    private raiseDust(
        key: string,
        puffs: readonly Puff[],
        at: number,
        timeline: Timeline,
        touched: Set<SVGElement>
    ) {
        puffs.forEach(({ drift, size }, k) => {
            const node = this.nodeOf(dustKey(key, k), touched)
            const pose = poseOf(node)
            this.tweened.add(pose)
            this.tweened.add(node)
            const from = at + k * DUST.stagger
            timeline.set(node, { opacity: 1 }, from)
            timeline.fromTo(
                pose,
                { scale: 0.2 },
                { scale: size, duration: DUST.swell, ease: 'power2.out', immediateRender: false },
                from
            )
            timeline.to(
                pose,
                {
                    x: drift * CELL,
                    y: -DUST.rise * CELL,
                    duration: DUST.swell + DUST.go,
                    ease: 'power1.out'
                },
                from
            )
            const goes = from + DUST.swell
            timeline.to(pose, { scale: 0, duration: DUST.go, ease: 'power1.in' }, goes)
            timeline.set(node, { opacity: 0 }, goes + DUST.go)
        })
    }

    private stageOf(key: string): { at: number } {
        const draw = this.stages.get(key)
        if (draw === undefined) throw Error(`${key} is drawn before it is made`)
        draw(0)
        return this.progress(draw, 0)
    }

    // Puts a tower together, returning when its roof is on.
    private construct(
        building: Building,
        from: number,
        timeline: Timeline,
        touched: Set<SVGElement>
    ): number {
        const key = buildingKey(building)
        const at = towerTime(building.height)
        timeline.to(this.stageOf(key), { at, duration: at, ease: 'none' }, from)
        this.raiseDust(key, TOWER_DUST, from + TOWER_LANDS, timeline, touched)
        return from + towerRoofed(building.height)
    }

    // A house the town settles is built.
    private settle(key: string, from: number, timeline: Timeline) {
        const at = homeTime()
        timeline.to(this.stageOf(key), { at, duration: at, ease: 'none' }, from)
    }
}
