import { tick } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import { ensureDuration, type AnimationContext } from '@tabletop/frontend-components'
import type { GameAction, Point } from '@tabletop/common'
import type { GuildId, HydratedFeudumGameState } from '@tabletop/feudum'
import {
    isDawnStep,
    planBoardMotion,
    ridesOf,
    type BoardMotion,
    type BoardPlan,
    type DawnTable,
    type MotionTarget,
    type MotionToken,
    type StandingSteps
} from './boardPlan.js'
import { planMoveBack } from './movesBack.js'
import type { DawnTally } from '$lib/model/dawnTally.svelte.js'
import type { WalkedPiece } from '$lib/model/dawnView.js'
import type { RestingCopy } from './flightAnimator.svelte.js'
import type { StepRings } from './stepRings.svelte.js'
import {
    guildAreaAt,
    PrintedStand,
    standsAt,
    type GuildStand,
    guildPoint,
    drawnMiddleAt,
    Rider
} from '$lib/utils/boardGeometry.js'
import { marksBetween, pointAlong } from '$lib/utils/pointAlong.js'

export interface MotionElement {
    readonly parentElement: { getAttribute(name: string): string | null } | null
    setAttribute(name: string, value: string): void
    removeAttribute(name: string): void
}

export interface MotionSurface {
    querySelector(selector: string): MotionElement | null
}

interface Pose extends Point {
    rotate: number
    scaleX: number
    scaleY: number
    size: number
    opacity: number
    /** R-4.2.2 */
    drop: number
}

const WorldPlacement = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*\)/

export interface BoardChangeArgs {
    readonly to: HydratedFeudumGameState
    readonly from?: HydratedFeudumGameState
    readonly action?: GameAction
    readonly undone?: GameAction
    readonly animationContext: AnimationContext
    readonly flightRoom?: number
    readonly walkers?: ReadonlySet<string>
    readonly standing?: StandingSteps
}

export interface DawnStage {
    readonly table: () => DawnTable
    readonly slideTo: (corner: Point, scale?: number) => void
    readonly rings: StepRings
    readonly tally: Pick<DawnTally, 'play'>
}

/** The presenter publishes state only after the last Action, so poses carry step to step. */
export class BoardAnimator {
    tokens: readonly MotionToken[] = $state.raw([])
    private earlier: readonly MotionToken[] = []

    private surface: MotionSurface | undefined
    private readonly areas = new Map<GuildId, MotionSurface>()
    private generation = 0
    private steps = 0
    private readonly poses = new Map<MotionElement, Pose>()
    private readonly areaPieces = new Map<MotionSurface, Set<MotionElement>>()
    private walkers: ReadonlySet<string> = new Set()

    constructor(
        private readonly reduced: () => boolean = () => prefersReducedMotion.current,
        private readonly carrier: (piece: string) => RestingCopy | undefined = () => undefined,
        /** A board put back stays mounted for 0.4 s; a change meanwhile plays on the table's board. */
        private readonly reading: (guild: GuildId) => boolean = () => true,
        private readonly guildStand: (guild: GuildId) => GuildStand = () => PrintedStand,
        private readonly stage?: DawnStage,
        private readonly goWith?: (walk: WalkedPiece) => void
    ) {}

    private liveAreas(): [GuildId, MotionSurface][] {
        return [...this.areas].filter(([guild]) => this.reading(guild))
    }

    readonly attach = (surface: MotionSurface) => {
        this.surface = surface
        return {
            destroy: () => {
                if (this.surface === surface) {
                    this.settle()
                    this.surface = undefined
                }
            }
        }
    }

    readsArea(guild: GuildId): boolean {
        return this.liveAreas().some(([read]) => read === guild)
    }

    readonly attachArea = (surface: MotionSurface, guild: GuildId) => {
        this.areas.set(guild, surface)
        this.areaPieces.set(surface, new Set())
        return {
            destroy: () => {
                if (this.areas.get(guild) === surface) {
                    this.areas.delete(guild)
                    this.forgetArea(surface)
                }
            }
        }
    }

    async onGameStateChange({
        to,
        from,
        action,
        undone,
        animationContext,
        flightRoom = 0,
        walkers = new Set(),
        standing
    }: BoardChangeArgs): Promise<number> {
        this.walkers = walkers
        if (!this.surface || !from) {
            return 0
        }
        const reduced = this.reduced()
        if (reduced && !action) {
            return 0
        }
        const apart = this.liveAreas().map(([guild]) => guild)
        const dawns = action !== undefined && isDawnStep(action)
        const table = dawns ? this.stage?.table() : undefined
        const built = action
            ? planBoardMotion({
                  from,
                  to,
                  action,
                  flightRoom,
                  apart,
                  ...(table ? { table } : {}),
                  ...(standing ? { standing } : {})
              })
            : planMoveBack({ from, to }, undone, apart)
        const plan = this.withOwnTokens(built)
        const flightsAt = built.flightsAt ?? 0
        const generation = this.generation
        const earlier = this.tokens
        this.earlier = earlier
        if (plan.tokens.length > 0) {
            this.tokens = [...this.tokens, ...plan.tokens]
            await tick()
        }
        if (generation !== this.generation) {
            return flightsAt
        }
        const timeline = animationContext.actionTimeline
        if (table) {
            this.setTheStage(timeline, built, generation, table)
        }
        if (reduced && dawns) {
            for (const motion of [...plan.motions].sort((a, b) => a.at - b.at)) {
                this.followWithoutTween(timeline, motion, generation, earlier, motion.at)
            }
            return flightsAt
        }
        if (reduced) {
            const landing = [...plan.motions].sort(
                (a, b) => a.at + a.duration - (b.at + b.duration)
            )
            for (const motion of landing) {
                this.followWithoutTween(timeline, motion, generation, earlier)
            }
            this.goWithTheLast(timeline, landing, generation)
            return 0
        }
        for (const motion of plan.motions) {
            this.schedule(timeline, motion, generation, earlier)
        }
        if (built.restsUntil !== undefined) {
            ensureDuration(timeline, built.restsUntil)
        }
        return flightsAt
    }

    private walkerOf({ target, path }: BoardMotion): string | undefined {
        const walks = path && 'piece' in target && !target.part && this.walkers.has(target.piece)
        return walks ? target.piece : undefined
    }

    private goWithTheLast(
        timeline: AnimationContext['actionTimeline'],
        landing: readonly BoardMotion[],
        generation: number
    ) {
        const last = landing.findLast((motion) => this.walkerOf(motion) !== undefined)
        const piece = last && this.walkerOf(last)
        const place = last?.path?.at(-1)
        if (piece !== undefined && place) {
            const rides = last?.rides
            const at = drawnMiddleAt(place, rides)
            timeline.call(
                () => {
                    if (generation === this.generation) {
                        this.goWith?.({ piece, at, along: 1, rides })
                    }
                },
                undefined,
                0
            )
        }
    }

    private setTheStage(
        timeline: AnimationContext['actionTimeline'],
        { rings = [], slides = [], scores }: BoardPlan,
        generation: number,
        { startsAt }: DawnTable
    ) {
        // The step before's rings go first, so none is up once the view has moved on.
        this.stage?.rings.play(timeline, rings, startsAt)
        for (const { at, corner, scale } of slides) {
            timeline.call(
                () => {
                    if (generation === this.generation) {
                        this.stage?.slideTo(corner, scale)
                    }
                },
                undefined,
                at
            )
        }
        if (scores) {
            this.stage?.tally.play(timeline, scores)
        }
    }

    /** One synchronous stroke, so no frame paints an old pose over the new state. */
    settle() {
        this.generation += 1
        for (const element of this.poses.keys()) {
            element.removeAttribute('transform')
            element.removeAttribute('opacity')
        }
        this.poses.clear()
        for (const pieces of this.areaPieces.values()) {
            pieces.clear()
        }
        if (this.tokens.length > 0) {
            this.tokens = []
        }
        this.earlier = []
    }

    private withOwnTokens(plan: BoardPlan): BoardPlan {
        const step = (this.steps += 1)
        const own = (token: string) => `${step}-${token}`
        const ownTarget = (target: MotionTarget): MotionTarget =>
            'token' in target ? { token: own(target.token) } : target
        return {
            tokens: plan.tokens.map((token) => ({ ...token, id: own(token.id) })),
            motions: plan.motions.map((motion) => ({
                ...motion,
                target: ownTarget(motion.target)
            }))
        }
    }

    private schedule(
        timeline: AnimationContext['actionTimeline'],
        motion: BoardMotion,
        generation: number,
        earlier: readonly MotionToken[]
    ) {
        if (motion.duration === 0) {
            timeline.call(() => this.land(motion, generation, earlier), undefined, motion.at)
            return
        }
        const clock = { t: 0 }
        let update: ((t: number) => void) | undefined
        timeline.to(
            clock,
            {
                t: 1,
                duration: motion.duration,
                ease: 'power1.inOut',
                onStart: () => {
                    update = this.begin(motion, generation, earlier)
                },
                onUpdate: () => update?.(clock.t)
            },
            motion.at
        )
    }

    private followWithoutTween(
        timeline: AnimationContext['actionTimeline'],
        motion: BoardMotion,
        generation: number,
        earlier: readonly MotionToken[],
        at = 0
    ) {
        const shows =
            motion.path ||
            motion.reveal ||
            motion.opacity !== undefined ||
            motion.scaleX !== undefined ||
            motion.size !== undefined
        if (shows) {
            timeline.call(() => this.land(motion, generation, earlier), undefined, at)
        }
    }

    private land(motion: BoardMotion, generation: number, earlier: readonly MotionToken[]) {
        if (generation !== this.generation) {
            return
        }
        const found = this.resolve(motion.target, earlier)
        if (!found) {
            const carry = this.carried(motion.target)
            const end = motion.path?.at(-1)
            if (carry && end) {
                carry.moveTo(end)
            }
            if (carry && motion.opacity !== undefined) {
                carry.fadeTo(motion.opacity)
            }
            return
        }
        const { element, pose, world, frame } = found
        pose.drop = this.dropOf(motion) ?? pose.drop
        const last = motion.path?.at(-1)
        const end = last && frame(last)
        if (end) {
            pose.x = end.x - world.x
            pose.y = end.y - world.y
            pose.size = end.size
        }
        pose.size = motion.size ?? pose.size
        if (motion.reveal) {
            pose.opacity = 1
        }
        pose.opacity = motion.opacity ?? pose.opacity
        pose.scaleX = motion.scaleX ?? pose.scaleX
        this.draw(element, pose)
    }

    private begin(
        motion: BoardMotion,
        generation: number,
        earlier: readonly MotionToken[]
    ): ((t: number) => void) | undefined {
        if (generation !== this.generation) {
            return undefined
        }
        const found = this.resolve(motion.target, earlier)
        if (!found) {
            const carry = this.carried(motion.target)
            if (!carry) {
                return undefined
            }
            const { path, opacity } = motion
            const from = carry.opacity
            return (t) => {
                if (generation !== this.generation) {
                    return
                }
                if (path) {
                    carry.moveTo(pointAlong(path, t))
                }
                if (opacity !== undefined) {
                    carry.fadeTo(from + (opacity - from) * t)
                }
            }
        }
        const { element, pose, world, frame } = found
        if (motion.reveal) {
            pose.opacity = 1
        }
        pose.drop = this.dropOf(motion) ?? pose.drop
        const start = { ...pose }
        const path = motion.path && [
            { x: start.x + world.x, y: start.y + world.y },
            ...motion.path.slice(1).map(frame)
        ]
        const last = motion.path?.at(-1)
        const size = motion.size ?? (last ? frame(last).size : start.size)
        const walker = this.walkerOf(motion)
        let walked = 0
        return (t) => {
            if (generation !== this.generation || this.poses.get(element) !== pose) {
                return
            }
            if (path) {
                const point = pointAlong(path, t)
                pose.x = point.x - world.x
                pose.y = point.y - world.y
            }
            pose.size = start.size + (size - start.size) * t
            if (motion.opacity !== undefined) {
                pose.opacity = start.opacity + (motion.opacity - start.opacity) * t
            }
            pose.scaleX =
                motion.scaleX === undefined
                    ? start.scaleX
                    : start.scaleX + (motion.scaleX - start.scaleX) * t
            if (motion.pulse) {
                const swell = (motion.pulse - 1) * Math.sin(Math.PI * t)
                pose.scaleX = start.scaleX * (1 + swell)
                pose.scaleY = start.scaleY * (1 + swell)
            }
            if (motion.turns) {
                pose.rotate = t < 1 ? 360 * motion.turns * t : 0
            }
            this.draw(element, pose)
            if (walker !== undefined) {
                const place = { x: pose.x + world.x, y: pose.y + world.y }
                const { rides } = motion
                const passed = path ? marksBetween(path, walked, t) : []
                walked = t
                this.goWith?.({
                    piece: walker,
                    at: drawnMiddleAt(place, rides),
                    along: t,
                    rides,
                    passed: passed.map((mark) => drawnMiddleAt(mark, rides))
                })
            }
        }
    }

    /** R-4.2.2 */
    private dropOf({ target, rides }: BoardMotion): number | undefined {
        if (rides === undefined || !('piece' in target)) {
            return undefined
        }
        const drawnUp = this.find(this.selectorOf({ piece: target.piece, part: 'rides' }))
        return (drawnUp ? Rider.rise : 0) - (rides ? Rider.rise : 0)
    }

    private carried(target: MotionTarget): RestingCopy | undefined {
        if (!('piece' in target)) {
            return undefined
        }
        return this.carrier(target.part === 'rides' ? ridesOf(target.piece) : target.piece)
    }

    private resolve(target: MotionTarget, earlier: readonly MotionToken[]) {
        const resting = BoardAnimator.restingTokenOf(target, earlier)
        const drawn =
            resting || ('resting' in target && target.resting)
                ? undefined
                : this.find(this.selectorOf(target))
        const element = resting
            ? this.find(this.selectorOf({ token: resting.id }))
            : (drawn ?? undefined)
        if (!element) {
            return undefined
        }
        for (const [area, pieces] of this.areaPieces) {
            if (area.querySelector(this.selectorOf(target)) === element) {
                pieces.add(element)
            }
        }
        const pose =
            this.poses.get(element) ?? this.firstPose(resting ? { token: resting.id } : target)
        this.poses.set(element, pose)
        const guild = resting?.guild
        const onToken = resting !== undefined || 'token' in target
        const frame = (point: Point): GuildStand => {
            const at = guild ? guildPoint(guild, point) : point
            return onToken ? this.standing(at) : { ...at, size: 1 }
        }
        return { element, pose, world: this.worldOf(element), frame }
    }

    takeResting(piece: string): boolean {
        const resting = this.earlier.findLast(({ rests }) => rests === piece)
        const element = resting && this.find(this.selectorOf({ token: resting.id }))
        if (!resting || !element) {
            return false
        }
        const pose = this.poses.get(element) ?? this.firstPose({ token: resting.id })
        pose.opacity = 0
        this.poses.set(element, pose)
        this.draw(element, pose)
        return true
    }

    private find(selector: string): MotionElement | null | undefined {
        return (
            this.liveAreas()
                .map(([, area]) => area.querySelector(selector))
                .find((found) => found !== null) ?? this.surface?.querySelector(selector)
        )
    }

    private static restingTokenOf(
        target: MotionTarget,
        earlier: readonly MotionToken[]
    ): MotionToken | undefined {
        if (!('piece' in target)) {
            return undefined
        }
        const rests = target.part === 'rides' ? ridesOf(target.piece) : target.piece
        return earlier.findLast((token) => token.rests === rests)
    }

    private forgetArea(area: MotionSurface) {
        for (const element of this.areaPieces.get(area) ?? []) {
            this.poses.delete(element)
        }
        this.areaPieces.delete(area)
    }

    private firstPose(target: MotionTarget): Pose {
        const token =
            'token' in target ? this.tokens.find(({ id }) => id === target.token) : undefined
        const place = token && this.standing(token.place)
        return {
            x: place?.x ?? 0,
            y: place?.y ?? 0,
            rotate: 0,
            scaleX: token?.scaleX ?? 1,
            scaleY: 1,
            size: token?.size ?? place?.size ?? 1,
            opacity: token ? 0 : 1,
            drop: 0
        }
    }

    private standing(point: Point): GuildStand {
        const guild = guildAreaAt(point)
        const stand = guild && !this.readsArea(guild) ? this.guildStand(guild) : PrintedStand
        return { ...standsAt(stand, point), size: stand.size }
    }

    private worldOf(element: MotionElement): Point {
        const placed = element.parentElement?.getAttribute('transform')?.match(WorldPlacement)
        return placed ? { x: Number(placed[1]), y: Number(placed[2]) } : { x: 0, y: 0 }
    }

    /** The attribute, not GSAP's matrix: Firefox leaves an SVG matrix's offset out of CSS zoom. */
    private draw(element: MotionElement, pose: Pose) {
        const { x, y, rotate, scaleX, scaleY, size, opacity, drop } = pose
        element.setAttribute(
            'transform',
            `translate(${this.rounded(x)} ${this.rounded(y + drop)}) rotate(${this.rounded(rotate)}) scale(${this.rounded(scaleX * size)} ${this.rounded(scaleY * size)})`
        )
        element.setAttribute('opacity', `${this.rounded(opacity)}`)
    }

    private selectorOf(target: MotionTarget): string {
        if ('token' in target) {
            return `[data-transient="${target.token}"]`
        }
        return target.part === 'rides'
            ? `[data-motion="${target.piece}"] [data-rides]`
            : `[data-motion="${target.piece}"]`
    }

    private rounded(value: number): number {
        return Math.round(value * 100) / 100
    }
}
