import type { AxialCoordinates, GameAction } from '@tabletop/common'
import { isMovePiece, isPlacePiece, type PieceKind } from '@tabletop/punct'

export type Lying = { kind: PieceKind; punct: AxialCoordinates; rotation: number }

export type LastTurn = {
    playerId: string
    // Where the piece placed or moved now lies.
    to: Lying
    // Where a moved piece lay before.
    from?: Lying
}

export function lastTurnOf(actions: readonly GameAction[]): LastTurn | undefined {
    const index = actions.findLastIndex((action) => isPlacePiece(action) || isMovePiece(action))
    const action = actions[index]
    if (isPlacePiece(action)) {
        return {
            playerId: action.playerId,
            to: { kind: action.kind, punct: action.punct, rotation: action.rotation }
        }
    }
    if (!isMovePiece(action) || action.metadata === undefined) return undefined
    const { kind, pieceId, fromRotation } = action.metadata
    const rotation = fromRotation ?? rotationBefore(actions.slice(0, index), pieceId)
    return {
        playerId: action.playerId,
        to: { kind, punct: action.to, rotation: action.rotation },
        from: rotation === undefined ? undefined : { kind, punct: action.from, rotation }
    }
}

// For a move recorded before it kept its rotation: the rotation the piece was last put down at,
// none while the history that put it down is not loaded yet.
function rotationBefore(actions: readonly GameAction[], pieceId: number): number | undefined {
    const earlier = actions.findLast(
        (action) =>
            (isPlacePiece(action) || isMovePiece(action)) && action.metadata?.pieceId === pieceId
    )
    return isPlacePiece(earlier) || isMovePiece(earlier) ? earlier.rotation : undefined
}
