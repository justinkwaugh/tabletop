import type { OffsetCoordinates } from '@tabletop/common'
import type { BoardSize } from '@tabletop/tak'
import { FLAT_PIECE, type BoardView } from './geometry.js'
import { stanceOf, type Stance } from './looks.js'
import { fullStones, HAND_HOVER, stackHeight, stoneZ, type Stones } from './stackLayout.js'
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
    // Lifted in the hand while a move is chosen.
    held?: boolean
    // Drawn this much smaller: seen straight down (`FLAT_PIECE`), and more so a stone small beside
    // its stack's foot (`mini`, `MINI`).
    scale?: number
    mini?: boolean
}

export type ShownBoard = { stacks: readonly ShownStack[]; hand?: Hand }

// Seen straight down, the stones under those a move may carry stand small beside the stack's
// foot, to its right, as a stack of their own in the same order, so their colours still show: at
// `scale` of a full stone, each `step` above the one below, the lowest level with the foot of the
// stack's lowest full stone. A stack of more than `fit` packs them closer, to stand no taller than
// `fit` would.
export const MINI = { scale: 0.2, x: 39, y: 25, step: 7, fit: 9 }

function miniStep(count: number): number {
    return count > MINI.fit ? (MINI.step * (MINI.fit - 1)) / (count - 1) : MINI.step
}

// Every piece of a shown board where it stands, far first and bottom up, so drawing them in this
// order puts nearer pieces in front.
export function layPieces(
    view: BoardView,
    size: BoardSize,
    board: ShownBoard,
    square: boolean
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
        const ids = stones.pieces
        const wall = stones.wall
        const full = fullStones(view, size, ids.length)
        const minis = ids.length - full
        const step = miniStep(minis)
        const flat = view.tilt === 1
        ids.forEach((id, index) => {
            if (index < minis) {
                pieces.push({
                    id,
                    coords,
                    z: 0,
                    stance: 'flat',
                    level: firstLevel + index,
                    x: center.x + MINI.x,
                    y: center.y + MINI.y - index * step,
                    scale: FLAT_PIECE * MINI.scale,
                    mini: true
                })
                return
            }
            const top = index === ids.length - 1
            const stance = stanceOf(size, id, wall && top)
            const z = lift + stoneZ(view, size, index - minis, full, stance !== 'flat')
            pieces.push({
                id,
                coords,
                z,
                stance,
                level: firstLevel + index,
                x: center.x,
                y: center.y - view.height(z),
                ...(held ? { held } : {}),
                ...(flat ? { scale: FLAT_PIECE } : {})
            })
        })
    }
    for (const stack of board.stacks) lay(stack.coords, stack, 0, 0, false)
    if (board.hand) {
        const below = stackAt(board.hand.coords)
        const lift = (below ? stackHeight(view, size, below, square) : 0) + HAND_HOVER
        lay(board.hand.coords, board.hand, lift, below?.pieces.length ?? 0, true)
    }
    return pieces.sort(
        (a, b) => view.center(a.coords).y - view.center(b.coords).y || a.level - b.level
    )
}
