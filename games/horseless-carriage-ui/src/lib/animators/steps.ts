import type { AnimationContext, TransitionStep } from '@tabletop/frontend-components'
import type { HydratedHorselessGameState } from '@tabletop/horseless-carriage'

export type Step = TransitionStep<HydratedHorselessGameState, AnimationContext>
