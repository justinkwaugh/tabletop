import type { OffsetCoordinates } from '@tabletop/common'
import type { BoardSize } from '@tabletop/tak'
import { STACK_STEP, type BoardView } from './geometry.js'
import { stanceOf, type Stance } from './looks.js'
import { HAND_HOVER, stackHeight } from './stackLayout.js'
import type { Hand, ShownStack } from './movePlan.js'

// One piece where it is drawn: its space, its height above the board, how it stands, and its base
// centre on screen.
export type PlacedPiece = {
    id: number
    coords: OffsetCoordinates
    z: number
    stance: Stance
    // Its place in its stack, from the bottom; the hand's pieces count on from the stack below.
    level: number
    x: number
    y: number
}

export type ShownBoard = { stacks: readonly ShownStack[]; hand?: Hand }

// With the stack limit on, a stack taller than this keeps this height: its stones sit closer, each
// showing as a thinner band of its colour.
export const STACK_CAP = 10

function stepFor(count: number, cap: number | undefined): number {
    if (cap === undefined || count <= cap) return STACK_STEP
    return (STACK_STEP * (cap - 1)) / (count - 1)
}

// Every piece of a shown board where it stands, far first and bottom up, so drawing them in this
// order puts nearer pieces in front.
export function layPieces(
    view: BoardView,
    size: BoardSize,
    board: ShownBoard,
    cap?: number
): PlacedPiece[] {
    const pieces: PlacedPiece[] = []
    const stackAt = (coords: OffsetCoordinates) =>
        board.stacks.find(
            (stack) => stack.coords.col === coords.col && stack.coords.row === coords.row
        )
    const lay = (
        coords: OffsetCoordinates,
        ids: readonly number[],
        wall: boolean,
        lift: number,
        firstLevel: number
    ) => {
        const center = view.center(coords)
        const step = stepFor(ids.length, lift === 0 ? cap : undefined)
        ids.forEach((id, index) => {
            const z = lift + index * step
            pieces.push({
                id,
                coords,
                z,
                stance: stanceOf(size, id, wall && index === ids.length - 1),
                level: firstLevel + index,
                x: center.x,
                y: center.y - view.height(z)
            })
        })
    }
    for (const stack of board.stacks) lay(stack.coords, stack.pieces, stack.wall, 0, 0)
    if (board.hand) {
        const below = stackAt(board.hand.coords)
        const lift = (below ? stackHeight(size, below.pieces, below.wall, cap) : 0) + HAND_HOVER
        lay(board.hand.coords, board.hand.pieces, board.hand.wall, lift, below?.pieces.length ?? 0)
    }
    return pieces.sort((a, b) => view.center(a.coords).y - view.center(b.coords).y || a.z - b.z)
}
