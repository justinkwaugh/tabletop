import type { AxialCoordinates, GameAction } from '@tabletop/common'
import { isMoveRing, isPlaceRing, isRemoveRing, isRemoveRow } from '@tabletop/yinsh'

// A marker or ring taken, where it stood, and whose it was: a row and a ring are taken by their
// owner.
export type Taken = { coords: AxialCoordinates; playerId: string }

export type LastTurn = {
    // The point a ring was placed on, or the point a ring left, where its marker stays, then the
    // point it reached.
    path: AxialCoordinates[]
    // The markers of each row taken since.
    markersTaken: Taken[]
    // Each ring taken off since.
    ringsTaken: Taken[]
}

// The latest ring placed or moved, and the rows and rings taken after it by either player.
export function lastTurnOf(actions: readonly GameAction[]): LastTurn | undefined {
    const index = actions.findLastIndex((action) => isPlaceRing(action) || isMoveRing(action))
    const action = actions[index]
    if (!isPlaceRing(action) && !isMoveRing(action)) return undefined
    const after = actions.slice(index + 1)
    return {
        path: isPlaceRing(action) ? [action.coords] : [action.from, action.to],
        markersTaken: after.flatMap((action) =>
            isRemoveRow(action)
                ? (action.metadata?.markers ?? []).map((coords) => ({
                      coords,
                      playerId: action.playerId
                  }))
                : []
        ),
        ringsTaken: after.flatMap((action) =>
            isRemoveRing(action) ? [{ coords: action.coords, playerId: action.playerId }] : []
        )
    }
}
