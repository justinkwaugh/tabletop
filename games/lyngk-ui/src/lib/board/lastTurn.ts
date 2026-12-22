import type { AxialCoordinates, GameAction } from '@tabletop/common'
import { isMoveStack, isPlacePiece } from '@tabletop/lyngk'

export type LastTurn = {
    // The point a piece was placed on, or the way a stack went: the point it left, each
    // LYNGK-point it passed, and the point it reached.
    path: AxialCoordinates[]
}

export function lastTurnOf(actions: readonly GameAction[]): LastTurn | undefined {
    const action = actions.findLast((action) => isPlacePiece(action) || isMoveStack(action))
    if (isPlacePiece(action)) return { path: [action.coords] }
    if (!isMoveStack(action)) return undefined
    return { path: [action.from, ...action.via, action.to] }
}
