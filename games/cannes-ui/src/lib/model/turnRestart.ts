import { ActionSource, playerUndoRestriction, type GameAction } from '@tabletop/common'
import { isDrawTiles } from '@tabletop/cannes'

export interface TurnRestart {
    target: GameAction
    undoneCount: number
}

export function turnRestart(
    actions: readonly GameAction[],
    playerId: string
): TurnRestart | undefined {
    const drawn = actions.findLastIndex(isDrawTiles)
    const own = actions.flatMap((action, position) =>
        position > drawn && action.source === ActionSource.User && action.playerId === playerId
            ? [position]
            : []
    )
    if (own.length < 2) return undefined
    const target = actions[own[0]]
    if (playerUndoRestriction(actions.slice(own[0]), target, playerId)) return undefined
    return { target, undoneCount: own.length }
}
