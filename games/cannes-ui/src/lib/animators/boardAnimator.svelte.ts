import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import { type Genre, GENRES, type HydratedCannesGameState } from '@tabletop/cannes'
import type { Point } from '@tabletop/common'
import type { CannesGameSession } from '$lib/model/session.svelte.js'
import { boardChange, type Placed, type Sailed } from './boardChange.js'
import { takeOf } from '$lib/model/take.js'
import { sweptTo } from './leaderHand.js'
import { NodePose } from './pose.js'
import { puffsOf, type Puff } from './puffs.js'

const ANIMATED: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

const DROP = { fall: 0.22, give: 0.05, back: 0.1 }
const SAIL = 0.9
const QUICK = 0.17
const SWEEP = 0.2
const CLAP = { open: 0.23, shut: 0.1, bounce: 0.04, settle: 0.05 }
const PUFF = { rise: 0.62, fade: 0.2, apart: 0.07 }

type State = HydratedCannesGameState
type Step = TransitionStep<State, AnimationContext>
type Timeline = gsap.core.Timeline

export class BoardAnimator {
    // As drawn: ahead of the session's own state while pieces move.
    pieces: State = $derived.by(() => this.session.gameState)
    puffs: readonly Puff[] = $state.raw([])
    presenting: boolean = $state(false)

    private readonly nodes = new Map<string, SVGGElement>()
    private readonly poses = new Map<SVGGElement, NodePose>()
    private readonly hands = new Map<Genre, SVGCircleElement>()
    private stick: HTMLElement | undefined
    private timeline: Timeline | undefined
    private finish: (() => void) | undefined
    private readonly listener = (step: Step) => this.onGameStateChange(step)

    constructor(private readonly session: CannesGameSession) {}

    readonly attach: Attachment = () => {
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

    hand(genre: Genre): Attachment<SVGCircleElement> {
        return (node) => {
            this.hands.set(genre, node)
            return () => {
                if (this.hands.get(genre) === node) this.hands.delete(genre)
            }
        }
    }

    readonly upperStick: Attachment<HTMLElement> = (node) => {
        this.stick = node
        return () => {
            if (this.stick === node) this.stick = undefined
        }
    }

    private async onGameStateChange({ kind, to, action, animationContext }: Step) {
        const { pieces: from, session } = this
        if (!ANIMATED.has(kind) || prefersReducedMotion.current) return
        const change = boardChange(from, to)
        const puffs = action ? puffsOf(to, action) : []
        const repriced = GENRES.filter(
            (genre) => this.hands.has(genre) && from.popularity[genre] !== to.popularity[genre]
        )
        const claps =
            action !== undefined && this.stick !== undefined && takeOf(from) !== takeOf(to)
        const isStill = change.placed.length === 0 && !change.sailed && puffs.length === 0
        if (isStill && repriced.length === 0 && !claps) return

        const shown = session.gameState
        this.pieces = to
        this.puffs = puffs
        this.presenting = true
        await tick()

        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(timeline, 0)
        this.timeline = timeline
        if (action) {
            for (const placed of change.placed) this.setDown(placed, timeline)
            for (const [index, puff] of puffs.entries()) {
                this.rise(puff, index * PUFF.apart, timeline)
            }
        }
        for (const genre of repriced) {
            const prices = [from.popularity[genre], to.popularity[genre]] as const
            this.sweep(genre, prices, action ? SWEEP : QUICK, timeline)
        }
        if (claps) this.clap(timeline)
        if (change.sailed) this.sail(change.sailed, action ? SAIL : QUICK, timeline)

        const finish = () => {
            if (this.finish !== finish) return
            this.finish = undefined
            this.timeline = undefined
            for (const [node, pose] of this.poses) {
                pose.rest()
                gsap.set(node, { clearProps: 'opacity' })
            }
            this.poses.clear()
            this.puffs = []
            this.presenting = false
            if (claps && this.stick) gsap.set(this.stick, { clearProps: 'transform' })
            // A switch of view while the step played has already shown another state.
            if (session.gameState !== shown) {
                for (const genre of repriced) {
                    const price = session.gameState.popularity[genre]
                    this.hands.get(genre)?.setAttribute('stroke-dasharray', sweptTo(price))
                }
                return
            }
            this.pieces = to
        }
        this.finish = finish
        animationContext.afterAnimations(finish)
    }

    private poseOf(key: string, center: Point): { node: SVGGElement; pose: NodePose } | undefined {
        const node = this.nodes.get(key)
        if (!node) return undefined
        const pose = this.poses.get(node) ?? new NodePose(node, center)
        this.poses.set(node, pose)
        return { node, pose }
    }

    private setDown({ key, center }: Placed, timeline: Timeline) {
        const drawn = this.poseOf(key, center)
        if (!drawn) return
        const { node, pose } = drawn
        const { fall, give, back } = DROP
        timeline.fromTo(
            pose,
            { y: -26, scale: 1.15 },
            { y: 0, scale: 1, duration: fall, ease: 'power2.in', immediateRender: true },
            0
        )
        timeline.fromTo(
            node,
            { opacity: 0 },
            { opacity: 1, duration: 0.1, ease: 'none', immediateRender: true },
            0
        )
        timeline.to(pose, { scale: 0.975, duration: give, ease: 'power1.out' }, fall)
        timeline.to(pose, { scale: 1, duration: back, ease: 'power1.inOut' }, fall + give)
    }

    private sail({ key, from, to }: Sailed, duration: number, timeline: Timeline) {
        const drawn = this.poseOf(key, to)
        if (!drawn) return
        timeline.fromTo(
            drawn.pose,
            { x: from.x - to.x, y: from.y - to.y },
            { x: 0, y: 0, duration, ease: 'sine.inOut', immediateRender: true },
            0
        )
    }

    private sweep(
        genre: Genre,
        [from, to]: readonly [number, number],
        duration: number,
        timeline: Timeline
    ) {
        const hand = this.hands.get(genre)
        if (!hand) return
        timeline.fromTo(
            hand,
            { attr: { 'stroke-dasharray': sweptTo(from) } },
            {
                attr: { 'stroke-dasharray': sweptTo(to) },
                duration,
                ease: 'sine.inOut',
                immediateRender: true
            },
            0
        )
    }

    private clap(timeline: Timeline) {
        const { stick } = this
        if (!stick) return
        const { open, shut, bounce, settle } = CLAP
        timeline.to(stick, { rotation: -3.4, duration: open, ease: 'power1.out' }, 0)
        timeline.to(stick, { rotation: 0, duration: shut, ease: 'power1.in' }, open)
        timeline.to(stick, { rotation: -0.4, duration: bounce, ease: 'none' }, open + shut)
        timeline.to(stick, { rotation: 0, duration: settle, ease: 'none' }, open + shut + bounce)
    }

    private rise({ key, at }: Puff, start: number, timeline: Timeline) {
        const drawn = this.poseOf(key, at)
        if (!drawn) return
        const { node, pose } = drawn
        const { rise, fade } = PUFF
        timeline.fromTo(
            pose,
            { y: 0, scale: 0.5 },
            { y: -74, scale: 1, duration: rise, ease: 'back.out(1.6)', immediateRender: true },
            start
        )
        timeline.fromTo(
            node,
            { opacity: 0 },
            { opacity: 1, duration: 0.08, ease: 'none', immediateRender: true },
            start
        )
        timeline.to(node, { opacity: 0, duration: fade, ease: 'none' }, start + rise)
    }
}
