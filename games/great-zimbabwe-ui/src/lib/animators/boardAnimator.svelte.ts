import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import type { HydratedZimbabweGameState } from '@tabletop/great-zimbabwe'
import type { ZimbabweGameSession } from '$lib/model/session.svelte.js'
import { isCraftsmanKey, piecesAdded } from './boardChange.js'
import { poseOf, setPose } from './svgPose.js'

const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

const SET_DOWN = { rise: -38, scale: 1.16, fall: 0.26, fade: 0.09 }
// The player has already seen their own tile lying on its site, as the tile in hand.
const PRESS_HOME = { rise: -10, scale: 1.07, fall: 0.16, fade: 0.05 }
const GIVE = { scale: 0.975, in: 0.05, out: 0.1 }
const STAGGER = 0.09
const QUICK = { duration: 0.16, scale: 1.06 }
const JUMP_LIMIT = 6
// A phone can take a few hundred milliseconds to draw the frame a new piece first shows in, and
// GSAP's clock jumps over any stall shorter than half a second, skipping the whole fall. While a
// piece is set down a stall longer than STALL counts as one frame, so the fall runs late but
// whole. GSAP cannot report its setting, so its default is put back as the piece lands.
const STALL = { threshold: 100, frame: 33 }
const GSAP_STALL = { threshold: 500, frame: 33 }
const MAX_DRAW_WAIT = 0.01

type Timeline = gsap.core.Timeline
type Step = TransitionStep<HydratedZimbabweGameState, AnimationContext>

export class BoardAnimator {
    // Runs ahead of the session's state while pieces are set down, so they are seen landing.
    pieces: HydratedZimbabweGameState = $derived.by(() => this.session.gameState)
    presenting = $state(false)

    private readonly nodes = new Map<string, SVGGElement>()
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    private timeline: Timeline | undefined
    private land: (() => void) | undefined

    constructor(private readonly session: ZimbabweGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.timeline?.kill()
            this.land?.()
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
            gsap.ticker.lagSmoothing(GSAP_STALL.threshold, GSAP_STALL.frame)
            this.pieces = this.session.gameState
            this.presenting = false
            throw error
        }
    }

    private async present({ kind, from, to, action, animationContext }: Step) {
        if (from === undefined || !ANIMATED_KINDS.has(kind) || prefersReducedMotion.current) return
        const coming = piecesAdded(from, to)
        // Pieces taken back leave before the state that lacks them is drawn; a step that also
        // lays some shows the new state at once.
        const going = coming.length === 0 ? piecesAdded(to, from) : []
        const moving = coming.length + going.length
        if (moving === 0 || moving > JUMP_LIMIT) return
        const quick = action === undefined
        const falling = !quick && coming.length > 0
        const shown = this.session.gameState

        if (coming.length > 0) this.pieces = to
        this.presenting = true
        if (falling) gsap.ticker.lagSmoothing(STALL.threshold, STALL.frame)
        const drawing = performance.now()
        await tick()
        // The context's timelines run from the moment it is made, just before this listener.
        const timeline = gsap.timeline()
        const wait = Math.min(MAX_DRAW_WAIT, (performance.now() - drawing) / 1000)
        animationContext.actionTimeline.add(timeline, wait)
        this.timeline = timeline

        const nodeOf = (key: string) => {
            const node = this.nodes.get(key)
            if (node === undefined) throw Error(`The piece ${key} is drawn before it moves`)
            return node
        }
        const touched = [...coming, ...going].map(nodeOf)
        const pressed = kind === 'own-action'
        coming.forEach((key, index) => {
            const node = nodeOf(key)
            if (quick) this.show(node, timeline)
            else {
                const tile = pressed && isCraftsmanKey(key)
                this.setDown(node, timeline, index * STAGGER, tile ? PRESS_HOME : SET_DOWN)
            }
        })
        for (const key of going) this.hide(nodeOf(key), timeline)

        const land = () => {
            if (this.land !== land) return
            this.land = undefined
            if (this.timeline === timeline) this.timeline = undefined
            if (falling) gsap.ticker.lagSmoothing(GSAP_STALL.threshold, GSAP_STALL.frame)
            for (const node of touched) {
                setPose(node, { x: 0, y: 0, scale: 1 })
                gsap.set(node, { clearProps: 'opacity' })
            }
            this.presenting = false
            // A switch of view while the step played has already shown another state, which
            // this one must not cover.
            if (this.session.gameState === shown) this.pieces = to
        }
        this.land = land
        animationContext.afterAnimations(land)
    }

    private setDown(node: SVGGElement, timeline: Timeline, at: number, drop: typeof SET_DOWN) {
        const pose = poseOf(node)
        timeline.fromTo(
            pose,
            { y: drop.rise, scale: drop.scale },
            { y: 0, scale: 1, duration: drop.fall, ease: 'power2.in', immediateRender: true },
            at
        )
        timeline.fromTo(
            node,
            { opacity: 0 },
            { opacity: 1, duration: drop.fade, ease: 'none', immediateRender: true },
            at
        )
        timeline.to(
            pose,
            { scale: GIVE.scale, duration: GIVE.in, ease: 'power1.out' },
            at + drop.fall
        )
        timeline.to(
            pose,
            { scale: 1, duration: GIVE.out, ease: 'power1.inOut' },
            at + drop.fall + GIVE.in
        )
    }

    private show(node: SVGGElement, timeline: Timeline) {
        timeline.fromTo(
            poseOf(node),
            { scale: QUICK.scale },
            { scale: 1, duration: QUICK.duration, ease: 'power1.out', immediateRender: true },
            0
        )
        timeline.fromTo(
            node,
            { opacity: 0 },
            { opacity: 1, duration: QUICK.duration, ease: 'none', immediateRender: true },
            0
        )
    }

    private hide(node: SVGGElement, timeline: Timeline) {
        timeline.to(
            poseOf(node),
            { scale: QUICK.scale, duration: QUICK.duration, ease: 'power1.in' },
            0
        )
        timeline.to(node, { opacity: 0, duration: QUICK.duration, ease: 'none' }, 0)
    }
}
