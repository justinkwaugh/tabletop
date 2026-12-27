import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import { assertExists, type Point } from '@tabletop/common'
import { CONNECTIONS, EMPIRES, REGIONS, isCampaign, type Units } from '@tabletop/pax-pamir'
import type { PaxGameSession } from '$lib/model/session.svelte.js'
import type { MapLayout } from '$lib/utils/mapGeometry.js'
import { EMPIRE_TONES, type PieceTones } from '$lib/utils/palette.js'
import { cardLead } from './cardAnimator.svelte.js'
import { ANIMATED_KINDS, type Step } from './motion.js'
import { poseOf } from './svgPose.js'
import { unitChanges, unmoved, type UnitChange, type UnitShape } from './unitChange.js'

const SET_DOWN = { rise: -46, scale: 1.14, fall: 0.28, fade: 0.09 }
const LIFT = { rise: -34, duration: 0.26 }
const MARCH = { perUnit: 0.0013, shortest: 0.45, longest: 0.8 }
const STAGGER = 0.09
const QUICK = 0.16
const JUMP_LIMIT = 9

enum Motion {
    Fall,
    Lift,
    March
}

export type Flight = {
    id: string
    motion: Motion
    at: Point
    to?: Point
    shape: UnitShape
    tones: PieceTones
    count: number
    lie: number
}

export class MapAnimator {
    // While pieces move, only those that stay where they are; the others are drawn in flight.
    units: Units = $derived.by(() => this.session.shownState.units)
    flights: Flight[] = $state.raw([])

    private layout: MapLayout | undefined
    private readonly nodes = new Map<string, SVGGElement>()
    private readonly listener = (step: Step) => this.present(step)
    private timeline: gsap.core.Timeline | undefined
    private land: (() => void) | undefined

    constructor(private readonly session: PaxGameSession) {}

    attach(layout: MapLayout): Attachment {
        return () => {
            this.layout = layout
            this.session.addGameStateChangeListener(this.listener)
            return () => {
                this.session.removeGameStateChangeListener(this.listener)
                this.timeline?.kill()
                this.land?.()
            }
        }
    }

    flight(id: string): Attachment<SVGGElement> {
        return (node) => {
            this.nodes.set(id, node)
            return () => {
                this.nodes.delete(id)
            }
        }
    }

    private async present(step: Step) {
        const { kind, from, to, action, animationContext } = step
        const layout = this.layout
        if (!layout || !from || !ANIMATED_KINDS.has(kind) || prefersReducedMotion.current) return
        const changes = unitChanges(from.units, to.units)
        if (changes.length === 0 || changes.length > JUMP_LIMIT) return
        const shown = this.session.gameState
        // The player's own campaign already lies on the map as they planned it.
        const planned = unitChanges(this.units, to.units).length === 0
        const flights = planned ? [] : this.flightsFor(layout, changes, action)

        this.units = planned ? to.units : unmoved(from.units, to.units)
        this.flights = flights
        const land = () => {
            if (this.land !== land) return
            this.land = undefined
            this.timeline = undefined
            this.flights = []
            // A switch of view while the step played has already shown another state.
            this.units = this.session.gameState === shown ? to.units : this.session.gameState.units
        }
        this.land = land
        animationContext.afterAnimations(land)
        if (flights.length === 0) return

        await tick()
        if (this.land !== land) return
        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(timeline, cardLead(step))
        this.timeline = timeline
        this.move(timeline, flights, action === undefined)
    }

    private move(timeline: gsap.core.Timeline, flights: readonly Flight[], quick: boolean) {
        const marches = flights.filter((flight) => flight.motion === Motion.March)
        const marched = Math.max(0, ...marches.map((flight) => this.marchTime(flight)))
        let landed = marched
        for (const flight of flights) {
            const node = this.nodes.get(flight.id)
            assertExists(node, 'A piece is drawn before it moves')
            const pose = poseOf(node)
            if (flight.motion === Motion.March && flight.to) {
                timeline.to(
                    pose,
                    {
                        x: flight.to.x - flight.at.x,
                        y: flight.to.y - flight.at.y,
                        duration: this.marchTime(flight),
                        ease: 'power1.inOut'
                    },
                    0
                )
            } else if (flight.motion === Motion.Lift) {
                const duration = quick ? QUICK : LIFT.duration
                timeline.to(pose, { y: LIFT.rise, duration, ease: 'power1.in' }, marched)
                timeline.to(node, { opacity: 0, duration, ease: 'none' }, marched)
            } else if (quick) {
                timeline.fromTo(
                    node,
                    { opacity: 0 },
                    { opacity: 1, duration: QUICK, ease: 'none', immediateRender: true },
                    0
                )
            } else {
                timeline.fromTo(
                    pose,
                    { y: SET_DOWN.rise, scale: SET_DOWN.scale },
                    {
                        y: 0,
                        scale: 1,
                        duration: SET_DOWN.fall,
                        ease: 'power2.in',
                        immediateRender: true
                    },
                    landed
                )
                timeline.fromTo(
                    node,
                    { opacity: 0 },
                    { opacity: 1, duration: SET_DOWN.fade, ease: 'none', immediateRender: true },
                    landed
                )
                landed += STAGGER
            }
        }
    }

    private flightsFor(
        layout: MapLayout,
        changes: readonly UnitChange[],
        action: Step['action']
    ): Flight[] {
        const campaign = isCampaign(action) ? action : undefined
        const empire = campaign?.metadata?.empire
        const { from, to, armies } = campaign ?? {}
        const flights: Flight[] = []
        if (empire && from && to && armies) {
            const army = { shape: 'army', owner: empire } as const
            flights.push({
                ...this.placed(layout, { ...army, place: from, count: armies }),
                id: 'march',
                motion: Motion.March,
                to: this.placed(layout, { ...army, place: to, count: armies }).at
            })
        }
        for (const change of changes) {
            const marching =
                flights.length > 0 &&
                change.shape === 'army' &&
                change.owner === empire &&
                (change.place === from || change.place === to)
            if (marching) continue
            flights.push({
                ...this.placed(layout, change),
                motion: change.count > 0 ? Motion.Fall : Motion.Lift
            })
        }
        return flights
    }

    private placed(layout: MapLayout, { shape, place, owner, count }: UnitChange): Flight {
        const base = {
            id: `${shape}:${place}:${owner}`,
            motion: Motion.Fall,
            shape,
            count: Math.abs(count)
        }
        const region = REGIONS.find((each) => each === place)
        const connection = CONNECTIONS.find((each) => each === place)
        const empire = EMPIRES.find((each) => each === owner)
        const tones = empire ? EMPIRE_TONES[empire] : this.session.tonesOf(owner)
        if (connection) {
            const road = layout.roads[connection]
            return { ...base, tones, at: road.center, lie: road.lie }
        }
        assertExists(region, 'A unit stands in a region or on a connection')
        const { x, y } = layout.regions[region]
        const at = { x, y: y + (shape === 'army' ? layout.armyY : layout.cubeY) }
        return { ...base, tones, at, lie: 0 }
    }

    private marchTime({ at, to }: Flight): number {
        if (!to) return 0
        const time = Math.hypot(to.x - at.x, to.y - at.y) * MARCH.perUnit
        return Math.min(MARCH.longest, Math.max(MARCH.shortest, time))
    }
}
