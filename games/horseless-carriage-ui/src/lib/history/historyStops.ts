import type { GameAction } from '@tabletop/common'
import {
    isAdvanceExpectations,
    isFinishBuild,
    isGrowDemand,
    isOpenMarket,
    isSettleFocus
} from '@tabletop/horseless-carriage'

// What follows from the rules but is worth a halt of its own when stepping through the game: a
// factory shown, the new order of play, what buyers now expect and the cards laid open.
export function haltsHistory(action: GameAction): boolean {
    return (
        isFinishBuild(action) ||
        isSettleFocus(action) ||
        isAdvanceExpectations(action) ||
        isGrowDemand(action) ||
        isOpenMarket(action)
    )
}

// What led from the halt before to the last of these actions.
export function sinceLastHalt(
    actions: readonly GameAction[],
    passesBy: (action: GameAction, next?: GameAction) => boolean
): GameAction[] {
    const halt = actions
        .slice(0, -1)
        .findLastIndex((action, index) => !passesBy(action, actions[index + 1]))
    return actions.slice(halt + 1)
}
