import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import { assertExists } from '@tabletop/common'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import {
    PHASES,
    phaseRank,
    type HydratedRoadsAndBoatsGameState,
    type Phase
} from '@tabletop/roads-and-boats'
import { isSetup, phaseOf, playerAtTable, turnOf } from '$lib/model/progress.js'
import type { RoadsAndBoatsGameSession } from '$lib/model/session.svelte.js'

type State = HydratedRoadsAndBoatsGameState
type Step = TransitionStep<State, AnimationContext>
type Stop = { readonly turn: number; readonly phase: Phase }
type Walk = { readonly from: Stop; readonly to: Stop; readonly playerId?: string }

export type Notice = Stop & { readonly playerId?: string }

const TOLD: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'reconciliation'
])

const SECONDS = { enter: 0.16, walk: 0.34, leaveRoad: 0.2, returnToRoad: 0.32, stay: 1.3 }
const OFF_ROAD_PERCENT = { start: -8, end: 108 }

export class TurnHerald {
    notice: Notice | undefined = $state.raw()

    private card: HTMLElement | undefined
    private walker: HTMLElement | undefined
    private reached: Stop | undefined
    private timeline: gsap.core.Timeline | undefined
    private rest: (() => void) | undefined
    private leaving: gsap.core.Tween | undefined
    private readonly listener = (step: Step) => this.onGameStateChange(step)

    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.dismiss()
        }
    }

    readonly attachCard: Attachment<HTMLElement> = (node) => {
        this.card = node
        return () => {
            if (this.card === node) this.card = undefined
        }
    }

    readonly attachWalker: Attachment<HTMLElement> = (node) => {
        this.walker = node
        return () => {
            if (this.walker === node) this.walker = undefined
        }
    }

    dismiss() {
        this.timeline?.kill()
        this.leaving?.kill()
        this.timeline = undefined
        this.leaving = undefined
        this.rest = undefined
        this.notice = undefined
    }

    private async onGameStateChange({ kind, from, to, action, animationContext }: Step) {
        const { gameState: shown, nextAtTable: playerId } = this.session
        if (!from || !TOLD.has(kind)) return this.dismiss()
        const isFirstStep = from.actionCount === shown.actionCount
        if (isFirstStep) this.reached = this.stopIn(from)
        const next = this.stopIn(to)
        if (!next) return this.dismiss()
        const before = this.reached
        // Between two decisions the state can still stand at an earlier phase.
        const goesOn = before === undefined || this.isLater(next, before)
        const after = goesOn ? next : before
        this.reached = after
        if (!goesOn && playerAtTable(shown) === playerId) {
            if (isFirstStep && kind !== 'other-action') this.dismiss()
            return
        }

        this.leaving?.kill()
        const isOpen = this.notice !== undefined
        const walk = { from: before ?? after, to: after, playerId }
        const isStill = action === undefined || prefersReducedMotion.current
        this.notice = { ...(isStill ? walk.to : walk.from), playerId }
        await tick()
        if (!this.notice) return
        this.play(walk, { isOpen, isStill }, animationContext)

        const rest = () => {
            if (this.rest !== rest) return
            this.rest = undefined
            this.timeline = undefined
            this.notice = { ...after, playerId }
            this.leaving = gsap.delayedCall(SECONDS.stay, () => this.dismiss())
        }
        this.rest = rest
        animationContext.afterAnimations(rest)
    }

    private play(
        { from, to, playerId }: Walk,
        { isOpen, isStill }: { isOpen: boolean; isStill: boolean },
        { actionTimeline }: AnimationContext
    ) {
        const { card, walker } = this
        assertExists(card, 'The notice has its card')
        assertExists(walker, 'The card has its walker')
        gsap.set(walker, { ...this.at(isStill ? to : from), opacity: 1 })
        if (isStill) return
        const timeline = gsap.timeline()
        this.timeline = timeline
        const start = isOpen ? 0 : SECONDS.enter
        if (!isOpen) {
            timeline.fromTo(
                card,
                { y: -16, opacity: 0 },
                {
                    y: 0,
                    opacity: 1,
                    duration: SECONDS.enter,
                    ease: 'power1.out',
                    immediateRender: true
                },
                0
            )
        }
        if (from.turn !== to.turn) {
            const back = start + SECONDS.leaveRoad
            timeline.to(
                walker,
                {
                    xPercent: OFF_ROAD_PERCENT.end,
                    opacity: 0,
                    duration: SECONDS.leaveRoad,
                    ease: 'sine.in'
                },
                start
            )
            timeline.call(() => (this.notice = { ...to, playerId }), [], back)
            timeline.fromTo(
                walker,
                { xPercent: OFF_ROAD_PERCENT.start, opacity: 0 },
                {
                    ...this.at(to),
                    opacity: 1,
                    duration: SECONDS.returnToRoad,
                    ease: 'sine.out',
                    immediateRender: false
                },
                back
            )
        } else if (from.phase !== to.phase) {
            timeline.to(
                walker,
                { ...this.at(to), duration: SECONDS.walk, ease: 'sine.inOut' },
                start
            )
        }
        actionTimeline.add(timeline, 0)
    }

    // GSAP counts xPercent in widths of the walker, which is as wide as its road.
    private at({ phase }: Stop) {
        return { xPercent: ((phaseRank(phase) + 0.5) / PHASES.length) * 100 }
    }

    private isLater(one: Stop, other: Stop): boolean {
        return one.turn === other.turn
            ? phaseRank(one.phase) > phaseRank(other.phase)
            : one.turn > other.turn
    }

    private stopIn(state: State): Stop | undefined {
        if (isSetup(state) || state.result) return undefined
        const viewer = state.oneAtATime ? undefined : this.session.me?.playerId
        return { turn: turnOf(state), phase: phaseOf(state, viewer) }
    }
}
