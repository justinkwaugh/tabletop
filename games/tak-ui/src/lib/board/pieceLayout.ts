import type { OffsetCoordinates } from '@tabletop/common'
import type { BoardSize } from '@tabletop/tak'
import type { BoardView } from './geometry.js'
import { stanceOf, type Stance } from './looks.js'
import { HAND_HOVER, stackHeight, stoneStep, topSqueeze, type Stones } from './stackLayout.js'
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
    // How much thinner a squeezed top stone shows (`topSqueeze`): it is drawn this much lower,
    // only its top this thick showing.
    squeeze: number
    x: number
    y: number
    // Lifted in the hand while a move is chosen.
    held?: boolean
}

export type ShownBoard = { stacks: readonly ShownStack[]; hand?: Hand }

// With the stack limit on, a stack taller than this keeps this height: its stones sit closer, each
// showing as a thinner band of its colour.
export const STACK_CAP = 5

// Every piece of a shown board where it stands, far first and bottom up, so drawing them in this
// order puts nearer pieces in front.
export function layPieces(
    view: BoardView,
    size: BoardSize,
    board: ShownBoard,
    square: boolean,
    cap?: number
): PlacedPiece[] {
    const pieces: PlacedPiece[] = []
    const stackAt = (coords: OffsetCoordinates) =>
        board.stacks.find(
            (stack) => stack.coords.col === coords.col && stack.coords.row === coords.row
        )
    const lay = (
        coords: OffsetCoordinates,
        stones: Stones,
        lift: number,
        firstLevel: number,
        held: boolean
    ) => {
        const center = view.center(coords)
        const step = stoneStep(stones, cap)
        const ids = stones.pieces
        const wall = stones.wall
        const squeeze = topSqueeze(view, size, stones, cap)
        ids.forEach((id, index) => {
            const top = index === ids.length - 1
            const z = lift + index * step - (top ? squeeze : 0)
            pieces.push({
                id,
                coords,
                z,
                stance: stanceOf(size, id, wall && top),
                level: firstLevel + index,
                squeeze: top ? squeeze : 0,
                x: center.x,
                y: center.y - view.height(z),
                ...(held ? { held } : {})
            })
        })
    }
    for (const stack of board.stacks) lay(stack.coords, stack, 0, 0, false)
    if (board.hand) {
        const below = stackAt(board.hand.coords)
        const lift = (below ? stackHeight(view, size, below, square, cap) : 0) + HAND_HOVER
        lay(board.hand.coords, board.hand, lift, below?.pieces.length ?? 0, true)
    }
    return pieces.sort(
        (a, b) => view.center(a.coords).y - view.center(b.coords).y || a.level - b.level
    )
}
