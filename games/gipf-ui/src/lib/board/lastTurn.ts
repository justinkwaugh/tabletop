import type { AxialCoordinates, GameAction } from '@tabletop/common'
import { isPushPiece, isRemoveRow, type BoardPiece } from '@tabletop/gipf'

export type LastTurn = {
    // The dot the piece came in from, then each spot of the line it pushed, up to the last that
    // moved.
    pushed: AxialCoordinates[]
    // The pieces taken since, where they stood.
    taken: BoardPiece[]
}

// The latest push and the rows taken after it, by either player.
export function lastTurnOf(actions: readonly GameAction[]): LastTurn | undefined {
    const pushIndex = actions.findLastIndex((action) => isPushPiece(action))
    const push = actions[pushIndex]
    if (!isPushPiece(push) || push.metadata === undefined) return undefined
    const { line, shifted } = push.metadata
    return {
        pushed: [push.dot, ...line.slice(0, shifted + 1)],
        taken: actions
            .slice(pushIndex + 1)
            .flatMap((action) => (isRemoveRow(action) ? (action.metadata?.removed ?? []) : []))
    }
}
