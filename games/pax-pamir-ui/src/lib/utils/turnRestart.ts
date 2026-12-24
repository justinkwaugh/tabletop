import { ActionSource, playerUndoRestriction, type GameAction } from '@tabletop/common'
import { ActionType, isAnswerPlayer, isChooseLoyalty, isEndTurn } from '@tabletop/pax-pamir'

export type TurnRestart = {
    target: GameAction
    undoneCount: number
}

const ACTION_TYPES: ReadonlySet<string> = new Set(Object.values(ActionType))

function belongsToTurn(action: GameAction): boolean {
    return ACTION_TYPES.has(action.type) && !isChooseLoyalty(action) && !isAnswerPlayer(action)
}

function isBefore(action: GameAction | undefined, later: GameAction): boolean {
    return (
        action !== undefined &&
        belongsToTurn(action) &&
        !isEndTurn(action) &&
        action.playerId === later.playerId
    )
}

// A turn is the run of one player's actions up to its End turn.
// `reach` is where in `actions` the ones Undo may take back begin, and `latest` the one a press
// of Undo takes back; the restart is offered only when it undoes more than Undo does and
// reaches the whole of the turn.
export function turnRestart(
    actions: readonly GameAction[],
    reach: number,
    latest: GameAction | undefined
): TurnRestart | undefined {
    if (!latest?.playerId || !belongsToTurn(latest)) return undefined
    let first = actions.findLastIndex((action) => action.id === latest.id)
    if (first < reach) return undefined
    let undoneCount = 1
    for (let position = first - 1; position >= 0; position--) {
        const action = actions[position]
        if (action.source !== ActionSource.User) continue
        if (!isBefore(action, latest)) break
        if (position < reach) return undefined
        first = position
        undoneCount++
    }
    if (undoneCount < 2) return undefined
    const target = actions[first]
    if (playerUndoRestriction(actions.slice(first), target, latest.playerId)) return undefined
    return { target, undoneCount }
}
