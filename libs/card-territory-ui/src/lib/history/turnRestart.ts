import { ActionSource, type GameAction, playerUndoRestriction } from '@tabletop/common'
import type { HistoryRules } from './historyEntries.js'

export type TurnRestart = { target: GameAction; undoneCount: number }

// Where the turn `latest` belongs to began, if there is more of it to take back than Undo would:
// `latest` is the action a press of Undo takes back, and `reach` the place in `actions` from which
// Undo may take back at all. A turn that began before it, or that another player acted in, is not
// restarted in part.
export function turnRestart(
    actions: readonly GameAction[],
    reach: number,
    latest: GameAction | undefined,
    { isTurnAction, factionOf, endsTurn }: HistoryRules
): TurnRestart | undefined {
    const playerId = latest?.playerId
    if (latest === undefined || playerId === undefined || !isTurnAction(latest)) return undefined
    const factionId = factionOf(latest)
    let first = actions.findLastIndex((action) => action.id === latest.id)
    let undoneCount = 1
    for (let position = first - 1; position >= 0; position--) {
        const action = actions[position]
        if (action?.source !== ActionSource.User) continue
        if (!isTurnAction(action) || factionOf(action) !== factionId || endsTurn?.(action)) break
        first = position
        undoneCount++
    }
    const target = actions[first]
    if (target === undefined || first < reach || undoneCount < 2) return undefined
    if (playerUndoRestriction(actions.slice(first), target, playerId)) return undefined
    return { target, undoneCount }
}
