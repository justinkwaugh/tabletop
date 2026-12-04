import type { Attachment } from 'svelte/attachments'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import type { HydratedTakGameState } from '@tabletop/tak'
import type { TakGameSession } from '$lib/model/session.svelte.js'

type Step = TransitionStep<HydratedTakGameState, AnimationContext>

const PLAYED: ReadonlySet<TransitionKind> = new Set<TransitionKind>(['own-action', 'other-action'])

// "Tak!" comes in with the move that brings the threat, as it is drawn once the move has landed.
// Shown any other way (a step back, leaving history, opening the game) it is simply there.
export class TakAnimator<T extends Element> {
    private arriving = false
    private readonly listener = async ({ kind, from, to, action }: Step) => {
        this.arriving =
            action !== undefined &&
            PLAYED.has(kind) &&
            from !== undefined &&
            !this.session.takThreatIn(from) &&
            this.session.takThreatIn(to)
    }

    constructor(
        private readonly session: TakGameSession,
        private readonly entry: (node: T) => { kill(): unknown }
    ) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        return () => this.session.removeGameStateChangeListener(this.listener)
    }

    // On the warning as it is drawn.
    readonly enter: Attachment<T> = (node) => {
        if (!this.arriving) return
        this.arriving = false
        const motion = this.entry(node)
        return () => {
            motion.kill()
        }
    }
}
