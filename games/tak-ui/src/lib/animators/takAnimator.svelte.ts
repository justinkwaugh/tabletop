import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import type { gsap } from 'gsap'
import type { GameAction } from '@tabletop/common'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import type { HydratedTakGameState } from '@tabletop/tak'
import type { TakGameSession } from '$lib/model/session.svelte.js'

type Step = TransitionStep<HydratedTakGameState, AnimationContext>

// The move bringing "Tak!", and the state it leads to.
export type TakArrival = { to: HydratedTakGameState; action: GameAction }

const PLAYED: ReadonlySet<TransitionKind> = new Set<TransitionKind>(['own-action', 'other-action'])

// "Tak!" comes in with the move that brings the threat: drawn, unseen, as the move's step starts,
// and popping up as the move lands. Shown any other way (a step back, leaving history, opening the
// game) it is simply there.
export class TakAnimator<T extends Element> {
    // While the step of a move bringing "Tak!" plays, that move: "Tak!" is drawn for it ahead of
    // the state it leads to, which draws it from then on.
    coming: TakArrival | undefined = $derived.by(() => {
        void this.session.gameState
        return undefined
    })
    private node: T | undefined
    private pop: gsap.core.Animation | undefined

    private readonly listener = async ({ kind, from, to, action, animationContext }: Step) => {
        this.finish()
        if (
            action === undefined ||
            !PLAYED.has(kind) ||
            from === undefined ||
            this.session.takThreatIn(from) ||
            !this.session.takThreatIn(to)
        ) {
            this.coming = undefined
            return
        }
        const coming = { to, action }
        this.coming = coming
        await tick()
        const node = this.node
        if (node === undefined || this.coming !== coming) return
        // Hidden from now, and popping up as the move lands, on a timeline of its own so the
        // next move need not wait for it.
        const pop = this.entry(node).pause(0)
        this.pop = pop
        animationContext.finalTimeline.call(() => void pop.play(), undefined, 0)
    }

    constructor(
        private readonly session: TakGameSession,
        private readonly entry: (node: T) => gsap.core.Animation
    ) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.pop?.kill()
            this.pop = undefined
        }
    }

    // On "Tak!" while it is drawn.
    readonly drawn: Attachment<T> = (node) => {
        this.node = node
        return () => {
            if (this.node !== node) return
            this.node = undefined
            this.pop?.kill()
            this.pop = undefined
        }
    }

    // A pop cut short by the next step ends where it was going.
    private finish() {
        this.pop?.progress(1).kill()
        this.pop = undefined
    }
}
