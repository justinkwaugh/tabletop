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
    lift: 0.38,
    liftHeight: 0.55,
    riseAt: 0.18,
    rise: 0.34,
    stagger: 0.09
}
// Steps without an action finish within the 0.2 s actionless budget.
const QUICK = 0.18
const MARK_FADE = 0.12
// The motion waits for the board to draw what it moves, but never longer than this.
const DRAW_WAIT = 0.01

type Timeline = gsap.core.Timeline
type Step = TransitionStep<HydratedStreetcarGameState, AnimationContext>

// A stretch of line being laid or taken up, from the corner `from`; `laid` is false while Undo
// takes it up.
export type Laying = { key: string; playerId: string; edge: EdgeId; from: CornerId; laid: boolean }

export function houseKey(house: House): string {
    return `house-${house.id}`
}

export function buildingKey(building: Building): string {
    return `building-${building.id}`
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

    private readonly nodes = new Map<string, SVGGElement>()
    private readonly layers = new Map<string, (along: number) => void>()
    private readonly markNodes = new Set<SVGElement>()
    private readonly markSetNodes = new Set<SVGElement>()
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

    mark: Attachment<SVGElement> = (element) => {
        this.markNodes.add(element)
        return () => {
            this.markNodes.delete(element)
        }
    }

    // Marks spread over the whole board go as the step starts: a fade of the whole set would be
    // drawn offscreen at the board's size on a phone.
    markSet: Attachment<SVGElement> = (element) => {
        this.markSetNodes.add(element)
        return () => {
            this.markSetNodes.delete(element)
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
    }

    private async present({ kind, to, from, action, animationContext }: Step) {
        if (from === undefined || !ANIMATED_KINDS.has(kind) || prefersReducedMotion.current) return
        const presenting = this.session.presentingState
        if (presenting !== undefined && presenting === this.abandoned) return
        this.abandoned = undefined
        const shown = this.session.gameState
        const quick = action === undefined

        const ids = <T extends { id: number }>(list: readonly T[]) => new Set(list.map((t) => t.id))
        const toHouses = ids(to.board.houses)
        const fromHouses = ids(from.board.houses)
        const toBuildings = ids(to.board.buildings)
        const fromBuildings = ids(from.board.buildings)
        const taken = from.board.houses.filter((house) => !toHouses.has(house.id))
        const returned = to.board.houses.filter((house) => !fromHouses.has(house.id))
        const raised = to.board.buildings.filter((building) => !fromBuildings.has(building.id))
        const razed = from.board.buildings.filter((building) => !toBuildings.has(building.id))
        const laying = this.layingBetween(from, to)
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
        for (const node of this.markSetNodes) {
            touched.add(node)
            timeline.set(node, { opacity: 0 }, 0)
        }
        for (const lay of laying) this.lay(lay, quick, timeline)
        for (const house of taken) this.lift(houseKey(house), quick, timeline, touched)
        for (const house of returned) this.drop(houseKey(house), timeline, touched)
        raised.forEach((building, index) =>
            this.raise(building, index, quick || !taken.length, timeline, touched)
        )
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
                    return { key: `lay-${edge}`, playerId: player.playerId, edge, from, laid: true }
                }),
                ...takenUp.map((edge): Laying => ({
                    key: `lay-${edge}`,
                    playerId: player.playerId,
                    edge,
                    from: start(edge, kept),
                    laid: false
                }))
            ]
        })
    }

    private lay(lay: Laying, quick: boolean, timeline: Timeline) {
        const draw = this.layers.get(lay.key)
        if (draw === undefined) throw Error('A stretch of line is drawn before it is laid')
        const progress = {
            at: lay.laid ? 0 : 1,
            get along() {
                return this.at
            },
            set along(along: number) {
                this.at = along
                draw(along)
            }
        }
        this.tweened.add(progress)
        timeline.fromTo(
            progress,
            { along: lay.laid ? 0 : 1 },
            {
                along: lay.laid ? 1 : 0,
                duration: quick ? QUICK : LIVE.lay,
                ease: quick ? 'power1.out' : 'power2.inOut',
                immediateRender: true
            },
            0
        )
    }

    private nodeOf(key: string, touched: Set<SVGElement>): SVGGElement {
        const node = this.nodes.get(key)
        if (node === undefined) throw Error(`${key} is drawn before it moves`)
        touched.add(node)
        return node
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
        timeline.call(
            () => {
                const rising = new Set(this.rising)
                rising.delete(building.id)
                this.rising = rising
            },
            undefined,
            at + time * 0.7
        )
    }

    private raze(key: string, timeline: Timeline, touched: Set<SVGElement>) {
        const node = this.nodeOf(key, touched)
        const pose = poseOf(node)
        this.tweened.add(pose)
        timeline.fromTo(pose, { stretch: 1 }, { stretch: 0, duration: QUICK, ease: 'power1.in' }, 0)
    }
}
