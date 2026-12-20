import { ActionSource, isInstructedAction, type GameAction } from '@tabletop/common'

export type DecidingSource = Pick<GameAction, 'source' | 'instructedBy'>

/** Whether the player made the decision: by hand, or through an autopass they declared. */
export function decidedByPlayer(action: DecidingSource): boolean {
    return action.source === ActionSource.User || isInstructedAction(action)
}
