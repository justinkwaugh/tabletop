import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import type { HydratedPaxGameState } from '@tabletop/pax-pamir'

export type Step = TransitionStep<HydratedPaxGameState, AnimationContext>

// A page load, a sync with the server or a switch of view shows the table as it is, unmoved.
export const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])
