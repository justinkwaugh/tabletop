import { isCapstone, type BoardSize } from '@tabletop/tak'
import { STONE_DEPTH } from './footprint.js'
import {
    CAPSTONE_HEIGHT,
    CELL,
    FLAT_PIECE,
    PIECE_SCALE,
    STACK_STEP,
    STONE_THICKNESS,
    TOP_REACH,
    type BoardView
} from './geometry.js'
import { stoneShape, type Stance } from './looks.js'

// How far the lifted hand hovers over the stack below it.
export const HAND_HOVER = 40

export type Stones = { pieces: readonly number[]; wall: boolean }

// How tall a stone stands as a wall: as deep as it is, square stones (`square`) or shaped.
export function wallHeight(size: BoardSize, id: number, square: boolean): number {
    return STONE_DEPTH[stoneShape(size, id, { square })] * PIECE_SCALE
}

// How tall a piece stands as it stands.
export function standingHeight(
    size: BoardSize,
    id: number,
    stance: Stance,
    square: boolean
): number {
    if (stance === 'capstone') return CAPSTONE_HEIGHT
    return stance === 'wall' ? wallHeight(size, id, square) : STONE_THICKNESS
}

// Seen straight down, each stone in a stack shows as far above the one below as lets a stack of
// as many as a move may carry, the board's size, stand `FLAT_CLEAR` short of the stone in the
// square beyond it: the smaller the board, the more of each stone's edge shows.
const FLAT_CLEAR = 4

// How far each stone in a stack sits above the one below it.
export function stoneStep(view: BoardView, size: BoardSize): number {
    if (view.tilt !== 1) return STACK_STEP
    const width = STONE_DEPTH.square * PIECE_SCALE * FLAT_PIECE
    return (CELL - width - FLAT_CLEAR) / (size - 1) / view.rise
}

// Seen straight down, a stack shows in full only as many stones as a move may carry off it, the
// board's size; the stones under them stand small beside its foot (`miniStones`).
export function fullStones(view: BoardView, size: BoardSize, count: number): number {
    return view.tilt === 1 ? Math.min(count, size) : count
}

// How high the `index`th of a stack's `count` full stones stands. Seen straight down, a wall or
// capstone on top (`standing`) stands centred on the stone under it rather than a step above:
// the looks show a stone's face where its foot is, so a step would show it off to one side.
export function stoneZ(
    view: BoardView,
    size: BoardSize,
    index: number,
    count: number,
    standing: boolean
): number {
    const centred = view.tilt === 1 && standing && index === count - 1 && index > 0
    return (centred ? index - 1 : index) * stoneStep(view, size)
}

// How tall a stack stands: its stones, and on top a flat stone, a wall or a capstone.
export function stackHeight(
    view: BoardView,
    size: BoardSize,
    stack: Stones,
    square: boolean
): number {
    const top = stack.pieces.at(-1)
    if (top === undefined) return 0
    const capstone = isCapstone(size, top)
    const topHeight = capstone
        ? CAPSTONE_HEIGHT
        : stack.wall
          ? wallHeight(size, top, square)
          : STONE_THICKNESS
    const count = fullStones(view, size, stack.pieces.length)
    return stoneZ(view, size, count - 1, count, capstone || stack.wall) + topHeight
}

// The highest point on screen of a piece `height` tall (`standingHeight`), standing at `z` above
// a space whose centre shows at `centerY`: its top face's far edge.
export function pieceTop(
    view: BoardView,
    centerY: number,
    z: number,
    stance: Stance,
    height: number
): number {
    const reach = stance === 'capstone' ? TOP_REACH.capstone : TOP_REACH.stone
    return centerY - view.height(z + height) - reach * view.tilt
}
