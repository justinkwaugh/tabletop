import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import type { AnimationContext, TransitionStep } from '@tabletop/frontend-components'
import type { HexId, HydratedUrGameState, UrGameState } from '@tabletop/ur-1830-bc'
import type { UrGameSession } from '$lib/model/session.svelte.js'
import { PiecePose, STEP_KINDS, listening } from './animation.js'

// The players' ownership markers as the board shows them, and how they change: a marker for
// newly bought land drops onto it, one taken off the board lifts away, a sold one turns face
// down, and one on land that gains a pump slides down out of its way. Moves without an action
// (undo, stepping through history) make the same changes quickly.

const DROP = { duration: 0.32, from: 1.35 }
const LIFT = { duration: 0.22, to: 0.6 }
const TURN = 0.15
const SLIDE = 0.3
// A step without an action ends within QUICK.
const QUICK = 0.18

type Step = TransitionStep<HydratedUrGameState, AnimationContext>

// A marker, keyed by its land and its player: land sold and bought by another player changes
// markers, so the old one can lift off while the new one drops on.
export type MarkerView = {
    key: string
    hexId: HexId
    playerId: string
    flipped: boolean
    // A pump stands on the land, so the marker sits below it.
    pumped: boolean
}

export function markersOf(state: UrGameState): MarkerView[] {
    const pumped = new Set(state.waterworks.map((waterwork) => waterwork.hexId))
    return Object.entries(state.land).map(([hexId, marker]) => ({
        key: `${hexId}|${marker.playerId}`,
        hexId,
        playerId: marker.playerId,
        flipped: marker.flipped,
        pumped: pumped.has(hexId)
    }))
}

export class MarkerAnimator {
    // What the board draws: while an action plays, every marker either state holds.
    markers: MarkerView[] = $derived.by(() => markersOf(this.session.gameState))

    private readonly nodes = new Map<string, SVGGElement>()
    private readonly listener = (step: Step) => this.present(step)
    private timeline: gsap.core.Timeline | undefined
    private landing: (() => void) | undefined

    // How far down a marker sits on its land, pump or not.
    constructor(
        private readonly session: UrGameSession,
        private readonly offsetOf: (hexId: HexId, pumped: boolean) => number
    ) {}

    readonly attach: Attachment = (element) =>
        listening(this.session, this.listener, () => {
            this.timeline?.kill()
            this.landing?.()
        })(element)

    marker(key: string): Attachment<SVGGElement> {
        return (node) => {
            this.nodes.set(key, node)
            return () => {
                if (this.nodes.get(key) === node) this.nodes.delete(key)
            }
        }
    }

    private async present({ kind, from, to, action, animationContext }: Step) {
        if (from === undefined || !STEP_KINDS.has(kind) || prefersReducedMotion.current) {
            return
        }
        const before = new Map(markersOf(from).map((marker) => [marker.key, marker]))
        const after = new Map(markersOf(to).map((marker) => [marker.key, marker]))
        const added = [...after.values()].filter((marker) => !before.has(marker.key))
        const removed = [...before.values()].filter((marker) => !after.has(marker.key))
        const turned = [...after.values()].filter(
            (marker) => before.has(marker.key) && before.get(marker.key)!.flipped !== marker.flipped
        )
        const slid = [...after.values()].filter(
            (marker) => before.has(marker.key) && before.get(marker.key)!.pumped !== marker.pumped
        )
        if (added.length + removed.length + turned.length + slid.length === 0) return

        this.timeline?.kill()
        this.landing?.()
        const shown = this.session.gameState
        const quick = action === undefined
        // Every marker either state holds, standing where it stood before.
        this.markers = [...before.values(), ...added]
        await tick()

        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(timeline, 0)
        this.timeline = timeline
        // One pose a marker, so a marker that both turns and slides writes one transform.
        const touched = new Map<string, { node: SVGGElement; pose: PiecePose }>()
        const poseOf = (key: string) => {
            const known = touched.get(key)
            if (known) return known
            const node = this.nodes.get(key)
            if (!node) return undefined
            const parts = { node, pose: new PiecePose(node) }
            touched.set(key, parts)
            return parts
        }

        // Land changing hands: the old marker lifts off before the new one drops on.
        const replaced = new Set(removed.map((marker) => marker.hexId))
        const lift = quick ? QUICK : LIFT.duration
        for (const marker of removed) {
            const parts = poseOf(marker.key)
            if (!parts) continue
            timeline.to(parts.pose, { scale: LIFT.to, duration: lift, ease: 'power1.in' }, 0)
            timeline.to(parts.node, { opacity: 0, duration: lift, ease: 'power1.in' }, 0)
        }
        for (const marker of added) {
            const parts = poseOf(marker.key)
            if (!parts) continue
            const start = !quick && replaced.has(marker.hexId) ? lift : 0
            const duration = quick ? QUICK : DROP.duration
            timeline.fromTo(
                parts.pose,
                { scale: quick ? 1.15 : DROP.from },
                {
                    scale: 1,
                    duration,
                    ease: quick ? 'power1.out' : 'back.out(1.8)',
                    immediateRender: true
                },
                start
            )
            timeline.fromTo(
                parts.node,
                { opacity: 0 },
                { opacity: 1, duration: duration * 0.5, ease: 'none', immediateRender: true },
                start
            )
        }
        // A marker turns over about its upright middle, changing face when edge on.
        for (const marker of turned) {
            const parts = poseOf(marker.key)
            if (!parts) continue
            const half = quick ? QUICK / 2 : TURN
            timeline.to(parts.pose, { turn: 0, duration: half, ease: 'power1.in' }, 0)
            timeline.call(() => this.setFlipped(marker.key, marker.flipped), [], half)
            timeline.to(parts.pose, { turn: 1, duration: half, ease: 'power1.out' }, half)
        }
        // Out of the way of a pump built on its land, or back once the pump is gone.
        for (const marker of slid) {
            const parts = poseOf(marker.key)
            if (!parts) continue
            const was = before.get(marker.key)!
            const drop =
                this.offsetOf(marker.hexId, marker.pumped) - this.offsetOf(was.hexId, was.pumped)
            timeline.to(
                parts.pose,
                { y: drop, duration: quick ? QUICK : SLIDE, ease: 'power2.inOut' },
                0
            )
        }

        const land = () => {
            if (this.landing === land) this.landing = undefined
            if (this.timeline === timeline) this.timeline = undefined
            for (const { pose } of touched.values()) pose.reset()
            // A switch of view while the markers moved has already shown another state.
            if (this.session.gameState !== shown) return
            this.markers = [...after.values()]
        }
        this.landing = land
        animationContext.afterAnimations(land)
    }

    private setFlipped(key: string, flipped: boolean) {
        this.markers = this.markers.map((marker) =>
            marker.key === key ? { ...marker, flipped } : marker
        )
    }
}
