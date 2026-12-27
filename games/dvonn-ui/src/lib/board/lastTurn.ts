import type { AxialCoordinates, GameAction } from '@tabletop/common'
import { isMoveStack, isPlacePiece } from '@tabletop/dvonn'

export type LastTurn = {
    // The space a piece was placed on, or the space a stack left then the one it landed on.
    path: AxialCoordinates[]
    // Where the stacks cut off from every DVONN piece stood.
    taken: AxialCoordinates[]
}

// `placings` is off where one player sets the whole board, as its pieces are setup, not turns.
export function lastTurnOf(
    actions: readonly GameAction[],
    placings: boolean
): LastTurn | undefined {
    const action = actions.findLast(
        (action) => (placings && isPlacePiece(action)) || isMoveStack(action)
    )
    if (isPlacePiece(action)) {
        return { path: [action.coords], taken: [] }
    }
    if (!isMoveStack(action)) return undefined
    return {
        path: [action.from, action.to],
        taken: (action.metadata?.removed ?? []).map(({ coords }) => coords)
    }
}
