import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import type { AnimationContext, TransitionStep } from '@tabletop/frontend-components'
import {
    upcomingDevelopmentOrder,
    type HydratedUrGameState,
    type KingdomId
} from '@tabletop/ur-1830-bc'
import type { UrGameSession } from '$lib/model/session.svelte.js'
import { PiecePose, STEP_KINDS, listening } from './animation.js'

// The order of development as the board shows it, and how it changes: a state whose colonized
// land reaches the six to become active pops into its place, one that falls short drops out,
// and states change places as land is bought and sold. Moves without an action (undo, stepping
// through history) make the same changes quickly.

// After the marker that made the change has dropped on.
const AFTER_MARKER = 0.2
const ENTER = { duration: 0.34, from: 0.4 }
const LEAVE = { duration: 0.22, to: 0.4 }
const SLIDE = 0.34
const QUICK = 0.18

type Step = TransitionStep<HydratedUrGameState, AnimationContext>

export type OrderTile = { kingdomId: KingdomId; place: number }

export class OrderAnimator {
    private static tilesOf(order: KingdomId[]): OrderTile[] {
        return order.map((kingdomId, place) => ({ kingdomId, place }))
    }

    // What the board draws: while an action plays, every tile either state holds.
    tiles: OrderTile[] = $derived.by(() =>
        OrderAnimator.tilesOf(upcomingDevelopmentOrder(this.session.gameState))
    )

    private readonly nodes = new Map<KingdomId, SVGGElement>()
    private readonly listener = (step: Step) => this.present(step)
    private timeline: gsap.core.Timeline | undefined
    private landing: (() => void) | undefined

    // How far apart the places are.
    constructor(
        private readonly session: UrGameSession,
        private readonly pitch: number
    ) {}

    readonly attach: Attachment = (element) =>
        listening(this.session, this.listener, () => {
            this.timeline?.kill()
            this.landing?.()
        })(element)

    tile(kingdomId: KingdomId): Attachment<SVGGElement> {
        return (node) => {
            this.nodes.set(kingdomId, node)
            return () => {
                if (this.nodes.get(kingdomId) === node) this.nodes.delete(kingdomId)
            }
        }
    }

    private async present({ kind, from, to, action, animationContext }: Step) {
        if (from === undefined || !STEP_KINDS.has(kind) || prefersReducedMotion.current) {
            return
        }
        const before = upcomingDevelopmentOrder(from)
        const after = upcomingDevelopmentOrder(to)
        if (before.length === after.length && before.every((id, i) => after[i] === id)) return

        this.timeline?.kill()
        this.landing?.()
        const shown = this.session.gameState
        const quick = action === undefined
        const added = OrderAnimator.tilesOf(after).filter(
            (tile) => !before.includes(tile.kingdomId)
        )
        const removed = before.filter((kingdomId) => !after.includes(kingdomId))
        const moved = after.filter(
            (kingdomId, place) => before.includes(kingdomId) && before.indexOf(kingdomId) !== place
        )
        // Every tile either state holds, standing where it stood before; new ones in their place.
        this.tiles = [...OrderAnimator.tilesOf(before), ...added]
        await tick()

        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(timeline, 0)
        this.timeline = timeline
        const start = quick ? 0 : AFTER_MARKER
        const touched: PiecePose[] = []
        const poseOf = (kingdomId: KingdomId) => {
            const node = this.nodes.get(kingdomId)
            if (!node) return undefined
            const pose = new PiecePose(node)
            touched.push(pose)
            return { node, pose }
        }

        for (const kingdomId of removed) {
            const parts = poseOf(kingdomId)
            if (!parts) continue
            const duration = quick ? QUICK : LEAVE.duration
            timeline.to(parts.pose, { scale: LEAVE.to, duration, ease: 'power1.in' }, start)
            timeline.to(parts.node, { opacity: 0, duration, ease: 'power1.in' }, start)
        }
        for (const kingdomId of moved) {
            const parts = poseOf(kingdomId)
            if (!parts) continue
            const shift = (after.indexOf(kingdomId) - before.indexOf(kingdomId)) * this.pitch
            timeline.to(
                parts.pose,
                { x: shift, duration: quick ? QUICK : SLIDE, ease: 'power2.inOut' },
                start
            )
        }
        // New states come in once the others have made room.
        const entry = quick ? 0 : start + (moved.length > 0 ? SLIDE * 0.6 : 0)
        for (const { kingdomId } of added) {
            const parts = poseOf(kingdomId)
            if (!parts) continue
            const duration = quick ? QUICK : ENTER.duration
            timeline.fromTo(
                parts.pose,
                { scale: quick ? 0.8 : ENTER.from },
                {
                    scale: 1,
                    duration,
                    ease: quick ? 'power1.out' : 'back.out(2)',
                    immediateRender: true
                },
                entry
            )
            timeline.fromTo(
                parts.node,
                { opacity: 0 },
                { opacity: 1, duration: duration * 0.5, ease: 'none', immediateRender: true },
                entry
            )
        }

        const land = () => {
            if (this.landing === land) this.landing = undefined
            if (this.timeline === timeline) this.timeline = undefined
            for (const pose of touched) pose.reset()
            // A switch of view while the tiles moved has already shown another state.
            if (this.session.gameState !== shown) return
            this.tiles = OrderAnimator.tilesOf(after)
        }
        this.landing = land
        animationContext.afterAnimations(land)
    }
}
