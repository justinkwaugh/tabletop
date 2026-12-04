import { isCapstone, type BoardSize } from '@tabletop/tak'
import { STONE_DEPTH } from './footprint.js'
import {
    CAPSTONE_HEIGHT,
    PIECE_SCALE,
    STACK_STEP,
    STONE_THICKNESS,
    TOP_REACH,
    type BoardView
} from './geometry.js'
import { stoneShape, type Stance } from './looks.js'

// How far the lifted hand hovers over the stack below it.
export const HAND_HOVER = 40

export type Stones = { pieces: readonly number[]; wall: boolean; spread?: number }

// How far each stone sits above the one below it. With a cap, a stack taller than the cap is drawn
// as tall as the cap, its stones closer. Stones can keep the spacing of a stack of another height
// (`spread`): a stack or hand a move lifts from such a stack keeps the spacing it had, and a stack
// a move takes past the cap keeps its own till the pieces landing on it have bounced.
export function stoneStep(stones: Stones, cap?: number): number {
    const count = stones.spread ?? stones.pieces.length
    if (cap === undefined || count <= cap) return STACK_STEP
    return (STACK_STEP * (cap - 1)) / (count - 1)
}

// How much thinner the top stone of a stack is drawn: with its stones closer than a stone is
// thick, a flat stone on top shows as thin a band as each stone under it. Seen straight down a
// stone shows no side, so none.
export function topSqueeze(view: BoardView, size: BoardSize, stones: Stones, cap?: number): number {
    const top = stones.pieces.at(-1)
    if (top === undefined || view.tilt === 1 || stones.wall || isCapstone(size, top)) return 0
    return Math.max(0, STONE_THICKNESS - stoneStep(stones, cap))
}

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

// How tall a stack stands: its stones, and on top a flat stone, a wall or a capstone.
export function stackHeight(
    view: BoardView,
    size: BoardSize,
    stack: Stones,
    square: boolean,
    cap?: number
): number {
    const top = stack.pieces.at(-1)
    if (top === undefined) return 0
    const topHeight = isCapstone(size, top)
        ? CAPSTONE_HEIGHT
        : stack.wall
          ? wallHeight(size, top, square)
          : STONE_THICKNESS - topSqueeze(view, size, stack, cap)
    return (stack.pieces.length - 1) * stoneStep(stack, cap) + topHeight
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
