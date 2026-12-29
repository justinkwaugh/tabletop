import {
    ActionSource,
    isStandingDeclaration,
    playerUndoRestriction,
    type GameAction
} from '@tabletop/common'
import { isEndPhase, isEndPlan, isPlanAhead, isSkipPhase } from '@tabletop/roads-and-boats'

export type TurnRestart = { target: GameAction; undoneCount: number }

export function turnRestart(
    actions: readonly GameAction[],
    reach: number,
    playerId: string
): TurnRestart | undefined {
    let first: number | undefined
    let undoneCount = 0
    for (let position = actions.length - 1; position >= 0; position--) {
        const action = actions[position]
        if (isSkipPhase(action) && action.playerId !== playerId) continue
        if (action.source !== ActionSource.User) break
        if (isStandingDeclaration(actions, position) || action.playerId !== playerId) continue
        if (isPlanAhead(action) || isEndPlan(action)) continue
        if (isEndPhase(action)) break
        first = position
        undoneCount++
    }
    if (first === undefined || first < reach || undoneCount < 2) return undefined
    const target = actions[first]
    if (playerUndoRestriction(actions.slice(first), target, playerId)) return undefined
    return { target, undoneCount }
}
