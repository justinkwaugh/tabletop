import {
    ActionSource,
    isStandingDeclaration,
    playerUndoRestriction,
    type GameAction
} from '@tabletop/common'

export type TurnRestart = { target: GameAction; undoneCount: number }

// Never part of a turn: one that began before `reach`, the first action Undo may take back, is not
// offered.
export function turnRestart(
    actions: readonly GameAction[],
    reach: number,
    playerId: string
): TurnRestart | undefined {
    let first: number | undefined
    let undoneCount = 0
    for (let position = actions.length - 1; position >= 0; position--) {
        const action = actions[position]
        // The game's own steps lie between two phases.
        if (action.source !== ActionSource.User) break
        if (isStandingDeclaration(actions, position)) continue
        if (action.playerId === playerId) {
            first = position
            undoneCount++
        } else break
    }
    if (first === undefined || first < reach || undoneCount < 2) return undefined
    const target = actions[first]
    if (playerUndoRestriction(actions.slice(first), target, playerId)) return undefined
    return { target, undoneCount }
}
