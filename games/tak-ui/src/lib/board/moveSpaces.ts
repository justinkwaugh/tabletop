import type { GameAction, OffsetCoordinates } from '@tabletop/common'
import { isMoveStack, isPlacePiece, stepFrom, type MoveStack, type PlacePiece } from '@tabletop/tak'

export type TakMove = PlacePiece | MoveStack
// `dropped`: how much of what was carried had been put down by each space landed on, up to all of
// it on the last; a placement's space has its one stone.
export type MoveSpaces = {
    from?: OffsetCoordinates
    landed: OffsetCoordinates[]
    dropped: number[]
}

// How strongly a space is shaded: a placement's space at full, the space a stack left at half, each
// it dropped on from there to full by how much of the carry had been put down there. Full lets the
// board show through a little.
export const FULL_SHADE = 0.8
export const LEFT_SHADE = FULL_SHADE / 2

export function landedShades(spaces: MoveSpaces): number[] {
    if (!spaces.from) return spaces.dropped.map(() => FULL_SHADE)
    return spaces.dropped.map((share) => LEFT_SHADE + (FULL_SHADE - LEFT_SHADE) * share)
}

export function isTakMove(action: GameAction | undefined): action is TakMove {
    return isPlacePiece(action) || isMoveStack(action)
}

export function moveSpacesOf(move: TakMove): MoveSpaces {
    if (isPlacePiece(move)) return { landed: [move.coords], dropped: [1] }
    const carried = move.drops.reduce((total, count) => total + count, 0)
    let down = 0
    return {
        from: move.from,
        landed: move.drops.map((_, index) => stepFrom(move.from, move.direction, index + 1)),
        dropped: move.drops.map((count) => (down += count) / carried)
    }
}
