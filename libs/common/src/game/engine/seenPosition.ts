import { Type, type Static } from 'typebox'
import { calculateActionChecksum } from '../../util/checksum.js'
import type { GameState } from '../model/gameState.js'
import {
    isInstructedAction,
    isOutOfTurnDeclaration,
    isStandingDeclaration
} from './actionHistory.js'
import { ActionSource, type GameAction } from './gameAction.js'
import { isSameSimultaneousGroup } from './playerUndo.js'

/** The position a Player chose an Action on, by which the host knows whether it is still there. */
export type SeenPosition = Static<typeof SeenPosition>
export const SeenPosition = Type.Object({
    actionCount: Type.Integer({ minimum: 0 }),
    actionChecksum: Type.Number(),
    /** The last move the Action follows, not counting those of its own simultaneous group. */
    afterMoveId: Type.Optional(Type.String({ maxLength: 64 })),
    /** How many Instructed Actions were played since that move, where there were any. */
    instructedSince: Type.Optional(Type.Integer({ minimum: 1 }))
})

/**
 * Undefined for a declaration, which stands whatever the others have done since, and while the
 * history has yet to load as far back as the move the Action follows.
 */
export function seenPosition(
    { actionCount, actionChecksum }: Pick<GameState, 'actionCount' | 'actionChecksum'>,
    actions: readonly GameAction[],
    action: GameAction
): SeenPosition | undefined {
    if (isOutOfTurnDeclaration(action)) return undefined
    const followed = whatItFollows(actions, action)
    if (followed.afterMoveId === undefined && actions.length < actionCount) return undefined
    return { actionCount, actionChecksum, ...followed }
}

/** Whether the history is still the one `seen` was taken from, with only `later` added since. */
export function continuesFrom(
    seen: SeenPosition,
    later: GameAction[],
    current: Pick<GameState, 'actionCount' | 'actionChecksum'>
): boolean {
    return (
        seen.actionCount + later.length === current.actionCount &&
        calculateActionChecksum(seen.actionChecksum, later) === current.actionChecksum
    )
}

/**
 * Whether `action` still follows the move it was chosen after. This holds where a history was
 * rewritten without a change to the position: by a replaced declaration, which renumbers what
 * came after it, or by what others undid within the Action's own group.
 */
export function followsSameMove(
    seen: SeenPosition,
    actions: readonly GameAction[],
    action: GameAction
): boolean {
    const { afterMoveId, instructedSince } = whatItFollows(actions, action)
    return afterMoveId === seen.afterMoveId && instructedSince === seen.instructedSince
}

function whatItFollows(
    actions: readonly GameAction[],
    action: GameAction
): Pick<SeenPosition, 'afterMoveId' | 'instructedSince'> {
    const position = actions.findLastIndex(
        (other, position) =>
            other.source === ActionSource.User &&
            !isStandingDeclaration(actions, position) &&
            !isSameSimultaneousGroup(other, action)
    )
    const afterMoveId = actions[position]?.id
    const instructedSince = actions.slice(position + 1).filter(isInstructedAction).length
    return {
        ...(afterMoveId ? { afterMoveId } : {}),
        ...(instructedSince ? { instructedSince } : {})
    }
}
