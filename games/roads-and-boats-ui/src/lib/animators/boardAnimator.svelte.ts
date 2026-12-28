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
import { assertExists, type GameAction } from '@tabletop/common'
import {
    isAloft,
    isDropGoods,
    isLandPlane,
    type HydratedRoadsAndBoatsGameState
} from '@tabletop/roads-and-boats'
import { TILE_WIDTH, type Point } from '$lib/map/geometry.js'
import type { MapDesk } from '$lib/model/mapDesk.svelte.js'
import type { RoadsAndBoatsGameSession } from '$lib/model/session.svelte.js'
import {
    boardChange,
    isNothing,
    travelerKey,
    type BoardChange,
    type Growth,
    type Settling,
    type Traveler
} from './boardChange.js'
import { Drive } from './drive.js'
import { exhibitionIn, type Exhibition, type View } from './exhibition.js'
import { NodePose } from './pose.js'
import { Route, legsOf } from './route.js'
import { playShow } from './showPlay.js'

const ANIMATED: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

// Seconds.
const QUICK = 0.17
const SETTLE = 0.24
const LEAVE = 0.18
const POP = 0.26
const DROP = { fall: 0.24, give: 0.05, back: 0.1 }
const BY_HAND = { above: 34, scale: 1.16 }
const FROM_THE_AIR = { above: 90, scale: 1.4 }
const TRIP = { least: 0.4, tile: 0.3, most: 1.8 }
const HEIGHT_OF_FLIGHT = 0.55
// An exhibition on the screen, and the buttons over the map that it stays clear of.
const SHOW_SIZE = { compact: 0.8, wide: 1.15 }
const BUTTONS = { compact: 50, wide: 8 }

type Timeline = gsap.core.Timeline
type State = HydratedRoadsAndBoatsGameState
type Step = TransitionStep<State, AnimationContext>
type Drawn = { node: SVGGElement; pose: NodePose; center: Point }

export class BoardAnimator {
    travelers: readonly Traveler[] = $state.raw([])
    presenting: boolean = $state(false)
    exhibition: Exhibition | undefined = $state.raw()

    private board: SVGSVGElement | undefined
    private readonly nodes = new Map<string, SVGGElement>()
    private drawn = new Map<SVGGElement, Drawn>()
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private timeline: Timeline | undefined
    private finish: (() => void) | undefined

    constructor(
        private readonly session: RoadsAndBoatsGameSession,
        private readonly map: MapDesk
    ) {}

    readonly attach: Attachment<SVGSVGElement> = (board) => {
        this.board = board
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.timeline?.kill()
            this.finish?.()
        }
    }

    piece(key: string): Attachment<SVGGElement> {
        return (node) => {
            this.nodes.set(key, node)
            return () => {
                if (this.nodes.get(key) === node) this.nodes.delete(key)
            }
        }
    }

    private async onGameStateChange(step: Step) {
        try {
            await this.present(step)
        } catch (error) {
            this.map.pieces = this.session.gameState
            this.travelers = []
            this.exhibition = undefined
            this.presenting = false
            throw error
        }
    }

    private async present({ kind, to, action, animationContext }: Step) {
        const { map, session } = this
        const from = map.pieces
        if (!ANIMATED.has(kind) || prefersReducedMotion.current || from.map !== to.map) return
        const change = boardChange(from, to, map.arrangement, map.arrangementOf(to))
        if (isNothing(change)) return
        const shown = session.gameState
        map.pieces = to
        const exhibition = action && this.exhibitionOf(from, action)
        this.travelers = exhibition ? arriving(change.travelers, exhibition) : change.travelers
        this.exhibition = exhibition
        this.presenting = true
        await tick()

        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(timeline, 0)
        this.timeline = timeline
        const { travelers } = this
        if (action) this.play({ ...change, travelers }, { from, action, exhibition }, timeline)
        else this.shift(change, timeline)

        const finish = () => {
            if (this.finish !== finish) return
            this.finish = undefined
            this.timeline = undefined
            for (const { node, pose } of this.drawn.values()) {
                pose.rest()
                gsap.set(node, { clearProps: 'opacity' })
            }
            this.drawn.clear()
            this.travelers = []
            this.exhibition = undefined
            this.presenting = false
            // A switch of view while the step played has already shown another state, which
            // this one must not cover.
            if (session.gameState === shown) map.pieces = to
        }
        this.finish = finish
        animationContext.afterAnimations(finish)
    }

    private play(
        change: BoardChange,
        {
            from,
            action,
            exhibition
        }: { from: State; action: GameAction; exhibition: Exhibition | undefined },
        timeline: Timeline
    ) {
        const legs = legsOf(from, from.land(), action)
        // Without a stop in the air it takes off and lands in one go.
        const flies = isLandPlane(action) && !isAloft(from.transporter(action.transporterId))
        const trips = change.travelers.map((traveler) => ({
            traveler,
            route: new Route(traveler.from, legs, traveler.to)
        }))
        const going = Math.max(0, ...trips.map(({ route }) => this.timeFor(route)))
        for (const { traveler, route } of trips) {
            const stays = traveler.id === exhibition?.caravanId
            this.travel(traveler, { route, duration: going, flies, stays }, timeline)
        }
        if (exhibition) {
            playShow(exhibition, {
                find: (key, center) => this.find(key, center),
                timeline,
                at: going,
                caravan: travelerKey(exhibition.caravanId)
            })
        }
        const growing = new Set(change.grown.map(({ key }) => key))
        for (const settling of change.settling) {
            const { key, fromScale } = settling
            this.slide(
                { ...settling, fromScale: growing.has(key) ? 1 : fromScale },
                SETTLE,
                timeline
            )
        }
        for (const grown of change.grown) {
            if (isDropGoods(action)) this.setDown(grown.key, 0, timeline, FROM_THE_AIR)
            else this.pop(grown, going * 0.75, timeline)
        }
        for (const [index, key] of change.built.entries()) {
            this.setDown(key, index * 0.08, timeline)
        }
    }

    private exhibitionOf(from: State, action: GameAction): Exhibition | undefined {
        const size = this.session.compact ? 'compact' : 'wide'
        const view = this.view(BUTTONS[size])
        return view && exhibitionIn(from, action, view, SHOW_SIZE[size])
    }

    // What of the map is not behind the ground or the buttons.
    private view(buttons: number): View | undefined {
        const { board, map, session } = this
        if (!map.stage) return undefined
        assertExists(board, 'The board is drawn')
        const drawn = visualClientRect(board)
        const { x, y, width } = board.viewBox.baseVal
        const scale = drawn.width / width
        const stage = map.stage.getBoundingClientRect()
        return {
            left: x + (stage.left - drawn.left) / scale,
            right: x + (stage.right - drawn.left) / scale,
            top: y + (stage.top + buttons - drawn.top) / scale,
            bottom: y + (stage.bottom - session.stripCover - drawn.top) / scale,
            scale
        }
    }

    // Undo and steps through the history: everything straight to its place.
    private shift(change: BoardChange, timeline: Timeline) {
        for (const { id, ...traveler } of change.travelers) {
            this.slide({ ...traveler, key: travelerKey(id) }, QUICK, timeline)
        }
        for (const settling of change.settling) this.slide(settling, QUICK, timeline)
    }

    private timeFor({ length }: Route): number {
        if (length < 1) return 0
        return Math.min(TRIP.most, TRIP.least + (length / TILE_WIDTH) * TRIP.tile)
    }

    private middleOf(node: SVGGElement): Point {
        const { x, y, width, height } = node.getBBox()
        return { x: x + width / 2, y: y + height / 2 }
    }

    private find(key: string, center?: Point): Drawn | undefined {
        const node = this.nodes.get(key)
        if (!node) return undefined
        const known = this.drawn.get(node)
        if (known) return known
        const about = center ?? this.middleOf(node)
        const drawn = { node, center: about, pose: new NodePose(node, about) }
        this.drawn.set(node, drawn)
        return drawn
    }

    private travel(
        traveler: Traveler,
        {
            route,
            duration,
            flies,
            stays
        }: { route: Route; duration: number; flies: boolean; stays: boolean },
        timeline: Timeline
    ) {
        const drawn = this.find(travelerKey(traveler.id), traveler.stand.at)
        if (!drawn) return
        const { pose, center } = drawn
        if (duration > 0) {
            const drive = new Drive((share) => {
                const { x, y } = route.at(share)
                const lift = flies ? Math.sin(share * Math.PI) * HEIGHT_OF_FLIGHT : 0
                const scale = traveler.fromScale + (1 - traveler.fromScale) * share + lift
                pose.moveTo({ x: x - center.x, y: y - center.y, scale })
            })
            timeline.fromTo(
                drive,
                { share: 0 },
                { share: 1, duration, ease: 'sine.inOut', immediateRender: true },
                0
            )
        }
        if (traveler.leaves && !stays) {
            timeline.to(drawn.node, { opacity: 0, duration: LEAVE, ease: 'none' }, duration)
        }
    }

    private slide({ key, from, to, fromScale }: Settling, duration: number, timeline: Timeline) {
        const drawn = this.find(key, to)
        if (!drawn) return
        const isResized = fromScale !== 1
        timeline.fromTo(
            drawn.pose,
            { x: from.x - to.x, y: from.y - to.y, ...(isResized ? { scale: fromScale } : {}) },
            {
                x: 0,
                y: 0,
                ...(isResized ? { scale: 1 } : {}),
                duration,
                ease: 'power1.inOut',
                immediateRender: true
            },
            0
        )
    }

    private pop({ key, center, isNew }: Growth, at: number, timeline: Timeline) {
        const drawn = this.find(key, center)
        if (!drawn) return
        timeline.fromTo(
            drawn.pose,
            { scale: isNew ? 0.4 : 1.22 },
            {
                scale: 1,
                duration: POP,
                ease: isNew ? 'back.out(1.8)' : 'power2.out',
                immediateRender: isNew
            },
            at
        )
        if (isNew) this.fadeIn(drawn, at, timeline)
    }

    private setDown(
        key: string,
        at: number,
        timeline: Timeline,
        { above, scale }: { above: number; scale: number } = BY_HAND
    ) {
        const drawn = this.find(key)
        if (!drawn) return
        const { fall, give, back } = DROP
        timeline.fromTo(
            drawn.pose,
            { y: -above, scale },
            { y: 0, scale: 1, duration: fall, ease: 'power2.in', immediateRender: true },
            at
        )
        this.fadeIn(drawn, at, timeline)
        timeline.to(drawn.pose, { scale: 0.975, duration: give, ease: 'power1.out' }, at + fall)
        timeline.to(
            drawn.pose,
            { scale: 1, duration: back, ease: 'power1.inOut' },
            at + fall + give
        )
    }

    private fadeIn({ node }: Drawn, at: number, timeline: Timeline) {
        timeline.fromTo(
            node,
            { opacity: 0 },
            { opacity: 1, duration: 0.1, ease: 'none', immediateRender: true },
            at
        )
    }
}

// The caravan goes to the home, and is gone only once its exhibition is over.
function arriving(
    travelers: readonly Traveler[],
    { caravanId, stop }: Exhibition
): readonly Traveler[] {
    return travelers.map((one) => (one.id === caravanId ? { ...one, to: stop } : one))
}
