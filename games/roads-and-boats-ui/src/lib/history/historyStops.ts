import type { GameAction } from '@tabletop/common'
import { isEndPlan, isPlanAhead, isStartTurn } from '@tabletop/roads-and-boats'

export function haltsHistory(action: GameAction): boolean {
    if (!isStartTurn(action) || !action.metadata) return false
    const { output, unattended } = action.metadata
    return output.length + unattended.length > 0
}

// That a player plans ahead is nobody else's business. That they kept the order of play is.
export function goesUntold(action: GameAction): boolean {
    return isEndPlan(action) || (isPlanAhead(action) && !action.metadata?.acceptedOrder)
}

export function sinceLastHalt(
    actions: readonly GameAction[],
    passesBy: (action: GameAction, next?: GameAction) => boolean
): GameAction[] {
    const halt = actions
        .slice(0, -1)
        .findLastIndex((action, index) => !passesBy(action, actions[index + 1]))
    return actions.slice(halt + 1)
}
