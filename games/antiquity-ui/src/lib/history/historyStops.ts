import type { GameAction } from '@tabletop/common'
import { isHarvest, isSetOrderOfPlay, isSufferFamine, totalGoods } from '@tabletop/antiquity'

// Events that follow from the rules, worth a halt of their own when stepping through the game: the
// cities shown with the order of play they bring, a harvest, and a famine that dug graves.
export function haltsHistory(action: GameAction): boolean {
    if (isSetOrderOfPlay(action)) return true
    if (isHarvest(action)) {
        return action.metadata?.players.some(({ goods }) => totalGoods(goods) > 0) ?? false
    }
    if (isSufferFamine(action)) {
        return action.metadata?.players.some(({ graves }) => graves > 0) ?? false
    }
    return false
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
