import { ActionSource, playerUndoRestriction, type GameAction } from '@tabletop/common'

export type TurnRestart = { target: GameAction; undoneCount: number }

// Where the turn `latest` belongs to began, if there is more of it to take back than Undo would.
// A turn is a run of one player's moves: the two always play in turn. `latest` is the action a
// press of Undo takes back, and `reach` the place in `actions` from which Undo may take back at
// all: a turn that began before it is not restarted in part.
export function turnRestart(
    actions: readonly GameAction[],
    reach: number,
    latest: GameAction | undefined
): TurnRestart | undefined {
    const playerId = latest?.playerId
    if (latest === undefined || playerId === undefined) return undefined
    let first: number | undefined
    let undoneCount = 0
    const end = actions.findLastIndex((action) => action.id === latest.id)
    for (let position = end; position >= 0; position--) {
        const action = actions[position]
        if (action.source !== ActionSource.User) continue
        if (action.playerId !== playerId) break
        first = position
        undoneCount++
    }
    if (first === undefined || first < reach || undoneCount < 2) return undefined
    const target = actions[first]
    if (playerUndoRestriction(actions.slice(first), target, playerId)) return undefined
    return { target, undoneCount }
}
