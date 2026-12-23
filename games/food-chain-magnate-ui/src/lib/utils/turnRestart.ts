import { ActionSource, playerUndoRestriction, type GameAction } from '@tabletop/common'
import { ActionType, isEndTurn } from '@tabletop/food-chain-magnate'
import { ACTION_STEPS } from './workDay.js'

export type TurnRestart = {
    target: GameAction
    undoneCount: number
}

const TURN_ACTIONS: ReadonlySet<string> = new Set([
    ...Object.keys(ACTION_STEPS),
    ActionType.PlaceCoffeeShop,
    ActionType.PlaceOfframp,
    ActionType.PlaceFreeMailbox,
    ActionType.PlaceMapTile,
    ActionType.SkipBonus,
    ActionType.EndTurn
])

function isBefore(action: GameAction | undefined, later: GameAction): boolean {
    return (
        action !== undefined && TURN_ACTIONS.has(action.type) && action.playerId === later.playerId
    )
}

// Offered only when it undoes more than Undo does and reaches the whole day.
export function turnRestart(
    actions: readonly GameAction[],
    firstUndoableIndex: number,
    undoable: GameAction | undefined
): TurnRestart | undefined {
    if (!undoable?.playerId || !TURN_ACTIONS.has(undoable.type)) return undefined
    let first = actions.findLastIndex((action) => action.id === undoable.id)
    if (first < firstUndoableIndex) return undefined
    let undoneCount = 1
    for (let position = first - 1; position >= 0; position--) {
        const action = actions[position]
        if (isEndTurn(action)) break
        if (action.source !== ActionSource.User) continue
        if (!isBefore(action, undoable)) break
        if (position < firstUndoableIndex) return undefined
        first = position
        undoneCount++
    }
    if (undoneCount < 2) return undefined
    const target = actions[first]
    if (playerUndoRestriction(actions.slice(first), target, undoable.playerId)) return undefined
    return { target, undoneCount }
}
