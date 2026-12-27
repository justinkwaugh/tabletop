import { ActionSource, playerUndoRestriction, type GameAction } from '@tabletop/common'
import { isChooseStart, isEndTurn } from '@tabletop/mexica'

export type TurnRestart = { target: GameAction; undoneCount: number }

// Where the turn under way began, if there is more of it to take back than Undo would. `latest` is
// the action a press of Undo takes back, and `reach` the place in `actions` from which Undo may
// take back at all: a turn that began before it is not restarted in part.
export function turnRestart(
    actions: readonly GameAction[],
    reach: number,
    latest: GameAction | undefined
): TurnRestart | undefined {
    const playerId = latest?.playerId
    if (latest === undefined || playerId === undefined) return undefined
    const inTurn = (action: GameAction) =>
        action.playerId === playerId && !isEndTurn(action) && !isChooseStart(action)
    let first: number | undefined
    let undoneCount = 0
    const end = actions.findLastIndex((action) => action.id === latest.id)
    for (let position = end; position >= 0; position--) {
        const action = actions[position]
        if (action.source !== ActionSource.User) continue
        if (!inTurn(action)) break
        first = position
        undoneCount++
    }
    if (first === undefined || first < reach || undoneCount < 2) return undefined
    const target = actions[first]
    if (playerUndoRestriction(actions.slice(first), target, playerId)) return undefined
    return { target, undoneCount }
}
