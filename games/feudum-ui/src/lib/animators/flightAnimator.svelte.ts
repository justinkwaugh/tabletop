import type { GuildId, SpaceId } from '@tabletop/feudum'
import type { Point } from '@tabletop/common'
import { tick } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import { AnimationContext } from '@tabletop/frontend-components'
import {
    DomFlightStage,
    type FlightStage,
    type HideableSource,
    type StagePlace
} from './flightAnchors.js'
import type { CardStand } from './cardGlide.js'
import { tallyThePlate } from './plateTallies.js'
import {
    guildAreaAt,
    LandscapeSize,
    PrintedStand,
    spaceGeometry,
    type GuildStand,
    guildPoint
} from '$lib/utils/boardGeometry.js'
import {
    planDirectFlights,
    planFlights,
    type Flight,
    type FlightChange,
    type FlightEnd,
    type FlightFace,
    type FlightLeg,
    type FlightPlan
} from './flightPlan.js'

export interface CopyElement {
    readonly style: Pick<CSSStyleDeclaration, 'visibility' | 'opacity' | 'transform'>
    querySelectorAll(selector: string): Iterable<CopySide>
}

export interface FlashElement {
    readonly style: Pick<CSSStyleDeclaration, 'opacity'>
}

interface BarrelLanding {
    readonly place: () => Point
    readonly size: number
    readonly onCard: boolean
}

export interface MapTagElement {
    readonly style: Pick<CSSStyleDeclaration, 'transform'>
}

export interface CopySide {
    getAttribute(name: string): string | null
    toggleAttribute(name: string, force: boolean): unknown
}

interface CopyPose extends Point {
    size: number
    readonly drawnAt: number
    /** In radians. */
    lean: number
    opacity: number
    turn: number
    side: number
    squash: number
    flash: number
    visible: boolean
}

export interface RestingCopy {
    readonly opacity: number
    moveTo(point: Point): void
    fadeTo(opacity: number): void
}

const ArcShare = 0.15
const SumLands = 0.65
const DesignSize = 48
const SquashShare = 0.22
const PieceStarts = { least: 0.8, most: 1.1 } as const
const PaidShare = 0.7

export class FlightAnimator {
    flights: readonly Flight[] = $state.raw([])

    private layer: FlightStage | undefined
    private generation = 0
    private steps = 0
    private readonly copies = new Map<string, CopyElement>()
    private readonly flashes = new Map<string, FlashElement>()
    private readonly poses = new Map<string, CopyPose>()
    private readonly leftFrom = new Map<string, StagePlace>()
    private readonly hidden = new Set<HideableSource>()
    private readonly toDeck = new Set<string>()
    deckStands = $state(false)
    private readonly earlier = new Map<string, readonly Flight[]>()
    barrelled: BarrelLanding | undefined = $state.raw()

    constructor(
        private readonly reduced: () => boolean = () => prefersReducedMotion.current,
        private readonly takeBoardToken: (piece: string) => boolean = () => false,
        private readonly reading: (guild: GuildId) => boolean = () => true,
        private readonly guildStand: (guild: GuildId) => GuildStand = () => PrintedStand,
        private readonly writWidth: () => number = () => DesignSize,
        private readonly deckWidth?: () => number
    ) {}

    readonly drawnSize = (face: FlightFace): number =>
        face.kind === 'writ' && face.faceShown ? this.writWidth() : DesignSize

    readonly attach = (layer: HTMLElement) =>
        this.useStage(new DomFlightStage(layer, this.reading, this.guildStand, this.deckWidth))

    readsApart(): readonly GuildId[] {
        return this.layer?.guildsApart?.() ?? []
    }

    useStage(stage: FlightStage) {
        this.layer = stage
        return () => {
            if (this.layer === stage) {
                this.layer = undefined
                stage.forget()
                queueMicrotask(() => {
                    if (!this.layer) {
                        this.settle()
                    }
                })
            }
        }
    }

    readonly copy = (id: string) => (element: CopyElement) => {
        this.copies.set(id, element)
        const pose = this.poses.get(id)
        if (pose) {
            this.drawCopy(element, pose, this.flashes.get(id))
        }
        return () => {
            if (this.copies.get(id) === element) {
                this.copies.delete(id)
            }
        }
    }

    readonly flashRing = (id: string) => (element: FlashElement) => {
        this.flashes.set(id, element)
        element.style.opacity = `${this.poses.get(id)?.flash ?? 0}`
        return () => {
            if (this.flashes.get(id) === element) {
                this.flashes.delete(id)
            }
        }
    }

    carrier(piece: string): RestingCopy | undefined {
        const flight = this.flights.findLast((one) => this.restsAs(one) === piece)
        const end = flight?.legs.at(-1)?.to
        if (!flight || end?.kind !== 'board') {
            return undefined
        }
        const pose = () => this.poses.get(flight.id)
        const guild = guildAreaAt(end.point)
        const onBoard = (point: Point) => (guild ? guildPoint(guild, point) : point)
        return {
            get opacity() {
                return pose()?.opacity ?? 1
            },
            moveTo: (point) => {
                const resting = pose()
                if (resting) {
                    const place = this.place({
                        kind: 'board',
                        point: onBoard(point),
                        size: end.size
                    })
                    resting.x = place.x
                    resting.y = place.y
                    resting.size = place.size
                    this.redraw(flight, resting)
                }
            },
            fadeTo: (opacity) => {
                const resting = pose()
                if (resting) {
                    resting.opacity = opacity
                    this.redraw(flight, resting)
                }
            }
        }
    }

    cardsOf(playerId: string): CardStand | undefined {
        return this.layer?.cardsOf?.(playerId)
    }

    /**
     * docs/hidden-information.md: read off public state and the Action as this seat received it.
     */
    plan(change: FlightChange): FlightPlan {
        const { from, to, action, viewerId, undone } = change
        if (!this.layer || (this.reduced() && !action)) {
            return {
                flights: [],
                seconds: 0,
                ...(this.layer && undone ? { tallies: tallyThePlate(change, []) } : {})
            }
        }
        const apart = this.layer.guildsApart?.() ?? []
        return action
            ? planFlights({ ...change, apart })
            : planDirectFlights({ from, to, viewerId, apart, ...(undone ? { undone } : {}) })
    }

    landsOnGoodsCard({ flights }: FlightPlan): number | undefined {
        const flight = flights.find(({ legs }) => {
            const end = legs[legs.length - 1].to
            return end.kind === 'barrel' && this.layer?.isOnGoodsCard?.(end)
        })
        return flight && this.landsAt(flight)
    }

    readonly overTheBarrel = ({ place, size }: BarrelLanding) =>
        this.keptAt(() => {
            const { x, y } = place()
            return { x, y: y - size / 2 }
        })

    readonly atTheLandscape = (spaceId: SpaceId) => {
        const end: FlightEnd = {
            kind: 'board',
            point: spaceGeometry(spaceId).landscape,
            size: LandscapeSize
        }
        return this.keptAt(() => {
            const { x, y, size } = this.place(end)
            return { x: x + size / 2, y: y - size / 2 }
        })
    }

    readonly atTheDeck = this.keptAt(() => this.place({ kind: 'deck', at: 'under' }))

    private keptAt(place: () => Point) {
        return ({ style }: MapTagElement) => {
            let frame = 0
            const follow = () => {
                const { x, y } = place()
                style.transform = `translate(${x}px, ${y}px)`
                frame = requestAnimationFrame(follow)
            }
            follow()
            return () => cancelAnimationFrame(frame)
        }
    }

    async playApart(plan: FlightPlan) {
        if (!this.layer || this.reduced() || plan.flights.length === 0) {
            return
        }
        const flights = this.numbered(plan)
        const context = new AnimationContext()
        await this.launchAll(flights, context, 0)
        await context.play()
        this.flights = this.flights.filter((flight) => !flights.includes(flight))
        for (const { id } of flights) {
            this.poses.delete(id)
        }
    }

    private numbered({ flights }: FlightPlan): Flight[] {
        const step = (this.steps += 1)
        return flights.map((flight) => ({ ...flight, id: `${step}-${flight.id}` }))
    }

    async play(plan: FlightPlan, animationContext: AnimationContext, startsAt: number) {
        if (plan.flights.length > 0) {
            await this.launchAll(this.numbered(plan), animationContext, startsAt)
        }
    }

    private async launchAll(
        flights: readonly Flight[],
        animationContext: AnimationContext,
        startsAt: number
    ) {
        const generation = this.generation
        for (const { id } of flights) {
            this.earlier.set(id, this.flights)
        }
        this.flights = [...this.flights, ...flights]
        await tick()
        if (generation !== this.generation) {
            return
        }
        const timeline = animationContext.actionTimeline
        if (this.reduced()) {
            const landing = [...flights].sort((a, b) => this.landsAt(a) - this.landsAt(b))
            for (const flight of landing) {
                // R-3.11.2 A split's goods are gone once it has stood, not before.
                const at = flight.from.kind === 'popup' ? startsAt : 0
                this.followWithoutTween(timeline, flight, generation, at)
            }
            return
        }
        for (const flight of flights) {
            this.schedule(timeline, flight, startsAt, generation)
        }
    }

    /** One synchronous stroke, so no frame paints a hidden source or a doubled piece. */
    settle() {
        this.generation += 1
        for (const element of this.hidden) {
            element.style.removeProperty('visibility')
        }
        this.hidden.clear()
        this.earlier.clear()
        this.poses.clear()
        this.leftFrom.clear()
        this.toDeck.clear()
        this.deckStands = false
        this.layer?.forget()
        if (this.barrelled?.onCard) {
            this.barrelled = undefined
        }
        if (this.flights.length > 0) {
            this.flights = []
        }
    }

    private place(end: FlightEnd): StagePlace {
        return this.layer?.locate(end) ?? { x: 0, y: 0, size: 0 }
    }

    private launch(flight: Flight): CopyPose {
        const known = this.poses.get(flight.id)
        if (known) {
            return known
        }
        const start = this.place(flight.from)
        const tookResting = this.leaveResting(flight)
        if (!tookResting && 'hide' in flight.from && flight.from.hide) {
            this.hide(start.source)
        }
        this.hide(this.waitingBefore(flight))
        const pose: CopyPose = {
            x: start.x,
            y: start.y,
            size: start.size,
            drawnAt: this.drawnSize(flight.face),
            lean: start.lean ?? 0,
            opacity: 1,
            turn: 1,
            side: 0,
            squash: 0,
            flash: 0,
            visible: true
        }
        this.poses.set(flight.id, pose)
        return pose
    }

    private hide(source: HideableSource | undefined) {
        if (source) {
            source.style.visibility = 'hidden'
            this.hidden.add(source)
        }
    }

    private waitingBefore({ face, legs }: Flight): HideableSource | undefined {
        const { to } = legs[legs.length - 1]
        const guild = to.kind === 'board' ? guildAreaAt(to.point) : undefined
        return guild && face.kind === 'marker' && face.rank
            ? this.layer?.waitingMarker?.(guild, face.playerId)
            : undefined
    }

    /**
     * R-4.5.3 A copy of the same step that takes the piece's place, as a rank's new holder does,
     * stays.
     */
    private leaveResting(flight: Flight): boolean {
        const { from } = flight
        if (from.kind !== 'board' || !from.piece) {
            return false
        }
        const resting = this.earlier
            .get(flight.id)
            ?.findLast((one) => this.restsAs(one) === from.piece && this.poses.get(one.id)?.visible)
        const pose = resting && this.poses.get(resting.id)
        if (resting && pose) {
            pose.visible = false
            this.redraw(resting, pose)
            return true
        }
        return this.takeBoardToken(from.piece)
    }

    private redraw(flight: Flight, pose: CopyPose) {
        const element = this.copies.get(flight.id)
        if (element) {
            this.drawCopy(element, pose, this.flashes.get(flight.id))
        }
    }

    private schedule(
        timeline: AnimationContext['actionTimeline'],
        flight: Flight,
        startsAt: number,
        generation: number
    ) {
        const { flash } = flight
        if (flash) {
            const clock = { t: 0 }
            timeline.to(
                clock,
                {
                    t: 1,
                    duration: flash.duration,
                    ease: 'none',
                    onUpdate: () => {
                        if (generation === this.generation) {
                            const pose = this.launch(flight)
                            pose.flash = Math.sin(Math.PI * clock.t)
                            this.redraw(flight, pose)
                        }
                    }
                },
                startsAt + flash.at
            )
        }
        const [first] = flight.legs
        const leaves = startsAt + first.at
        const standsAt = flight.from.kind === 'popup' ? startsAt : 0
        if (flight.standsOver && flight.from.kind === 'popup') {
            timeline.call(
                () => {
                    if (generation === this.generation) {
                        this.leftFrom.set(flight.id, this.place(flight.from))
                    }
                },
                undefined,
                startsAt
            )
        }
        // R-6.2 A stage's tabs are gone as its sums leave, so where they stood is read then.
        if (flight.from.kind === 'stage') {
            timeline.call(
                () => {
                    if (generation === this.generation) {
                        this.leftFrom.set(flight.id, this.place(flight.from))
                    }
                },
                undefined,
                leaves
            )
        }
        if (flight.standsOver && leaves > standsAt) {
            timeline.to(
                {},
                {
                    duration: leaves - standsAt,
                    onUpdate: () => {
                        if (generation === this.generation) {
                            this.fly(flight, flight.from, first, 0, 0)
                        }
                    }
                },
                standsAt
            )
        }
        let from = flight.from
        let sides = 0
        for (const leg of flight.legs) {
            const source = from
            const side = leg.turnTo ? (sides += 1) : sides
            const isLast = leg === flight.legs.at(-1)
            const clock = { t: 0 }
            timeline.to(
                clock,
                {
                    t: 1,
                    duration: leg.duration,
                    ease: 'power1.inOut',
                    onUpdate: () => {
                        if (generation === this.generation) {
                            this.fly(flight, source, leg, clock.t, side)
                            if (isLast && clock.t >= 1) {
                                this.takeIn(flight)
                            }
                        }
                    }
                },
                startsAt + leg.at
            )
            from = leg.to
        }
    }

    private fly(flight: Flight, source: FlightEnd, leg: FlightLeg, t: number, side: number) {
        const pose = this.launch(flight)
        const lay = source === flight.from ? this.leftFrom.get(flight.id) : undefined
        const from = lay ?? this.place(source)
        const to = this.place(leg.to)
        const rise = leg.arc ? Math.hypot(to.x - from.x, to.y - from.y) * ArcShare : 0
        pose.x = this.lerp(from.x, to.x, t)
        pose.y = this.lerp(from.y, to.y, t) - rise * Math.sin(Math.PI * t)
        pose.size = this.lerp(
            this.sizeAt(flight, source, from.size, source !== flight.from),
            this.sizeAt(flight, leg.to, to.size, true),
            t
        )
        pose.lean = this.lerp(from.lean ?? 0, to.lean ?? 0, t)
        pose.flash = 0
        if (leg.clear) {
            pose.y = Math.min(pose.y, this.layer?.lowestToDeck?.(pose.x, pose.size) ?? Infinity)
        }
        if (leg.to.kind === 'deck') {
            this.toDeck.add(flight.id)
            this.deckStands = true
        }
        if (leg.turnTo) {
            pose.side = t >= 0.5 ? side : side - 1
            pose.turn = t >= 1 ? 1 : Math.abs(1 - 2 * t)
        }
        pose.squash = leg.squash ? Math.sin(Math.PI * t) : 0
        if (leg.fade) {
            pose.opacity = 1 - t
        }
        this.redraw(flight, pose)
    }

    private sizeAt(flight: Flight, end: FlightEnd, size: number, arrives: boolean): number {
        if (flight.face.kind === 'sum') {
            return arrives ? DesignSize * SumLands : DesignSize
        }
        const full = this.isPiece(flight) ? this.layer?.pieceSize?.() : undefined
        const isDrawnThere = end.kind === 'popup' || (end.kind === 'board' && end.rests)
        if (full === undefined || isDrawnThere) {
            return size
        }
        if (end.kind === 'seat' || end.kind === 'barrel') {
            return full
        }
        return arrives
            ? full * PaidShare
            : Math.min(full * PieceStarts.most, Math.max(full * PieceStarts.least, size))
    }

    private goesUnder({ legs }: Flight): boolean {
        return legs.at(-1)?.to.kind === 'deck'
    }

    private isPiece({ face }: Flight): boolean {
        return ['good', 'shilling', 'marker', 'target'].includes(face.kind)
    }

    private takeIn(flight: Flight) {
        const pose = this.poses.get(flight.id)
        const { to } = flight.legs[flight.legs.length - 1]
        if (pose && to.kind === 'barrel') {
            const place = this.layer?.followBarrel?.(to)
            const onCard = this.layer?.isOnGoodsCard?.(to) ?? false
            this.barrelled = place && { place, size: pose.size, onCard }
        }
        const joinsPlate = flight.face.kind === 'tile' && this.layer?.isOnPlate?.(to) === true
        const goesHome = flight.row === 'pawns' && to.kind === 'seat'
        const isUnder = this.goesUnder(flight)
        const isCounted = flight.face.kind === 'sum'
        const isTaken = this.isPiece(flight) || joinsPlate || goesHome || isUnder || isCounted
        const lies = this.restsAs(flight) || to.kind === 'popup'
        if (isUnder) {
            this.toDeck.delete(flight.id)
            this.deckStands = this.toDeck.size > 0
        }
        if (pose && isTaken && !lies) {
            pose.visible = false
            this.redraw(flight, pose)
        }
    }

    private followWithoutTween(
        timeline: AnimationContext['actionTimeline'],
        flight: Flight,
        generation: number,
        at: number
    ) {
        const last = flight.legs[flight.legs.length - 1]
        timeline.call(
            () => {
                if (generation !== this.generation) {
                    return
                }
                const pose = this.launch(flight)
                const end = this.place(last.to)
                pose.x = end.x
                pose.y = end.y
                pose.size = this.sizeAt(flight, last.to, end.size, true)
                pose.lean = end.lean ?? 0
                pose.side = flight.legs.filter(({ turnTo }) => turnTo).length
                pose.opacity = last.fade ? 0 : 1
                this.redraw(flight, pose)
                this.takeIn(flight)
            },
            undefined,
            at
        )
    }

    private drawCopy(element: CopyElement, pose: CopyPose, flash: FlashElement | undefined) {
        const { style } = element
        style.visibility = pose.visible ? 'visible' : 'hidden'
        style.opacity = `${pose.opacity}`
        const scale = pose.size / pose.drawnAt
        const lean = pose.lean === 0 ? '' : `rotate(${pose.lean}rad) `
        const wide = 1 + SquashShare * pose.squash
        const low = 1 - SquashShare * pose.squash
        style.transform = `translate(${pose.x}px, ${pose.y}px) ${lean}scale(${scale * pose.turn * wide}, ${scale * low})`
        if (flash) {
            flash.style.opacity = `${pose.flash}`
        }
        for (const side of element.querySelectorAll('[data-flight-side]')) {
            side.toggleAttribute(
                'hidden',
                Number(side.getAttribute('data-flight-index')) !== pose.side
            )
        }
    }

    private landsAt(flight: Flight): number {
        const last = flight.legs[flight.legs.length - 1]
        return last.at + last.duration
    }

    private restsAs(flight: Flight): string | undefined {
        const end = flight.legs.at(-1)?.to
        return end?.kind === 'board' ? end.rests : undefined
    }

    private lerp(from: number, to: number, t: number): number {
        return from + (to - from) * t
    }
}
