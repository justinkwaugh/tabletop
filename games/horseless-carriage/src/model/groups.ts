import { ActionType } from '../definition/actions.js'
import type { HydratedHorselessGameState } from './gameState.js'

/** Players hand in their factories at the same time, unless they share a screen. */
export function simultaneousGroupId(
    state: HydratedHorselessGameState,
    type: ActionType
): string | undefined {
    return type === ActionType.SubmitBuild && !state.oneAtATime ? `build-${state.year}` : undefined
}
