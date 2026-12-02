import { isCapstone, type BoardSize } from '@tabletop/tak'
import { CAPSTONE_HEIGHT, STACK_STEP, STONE_THICKNESS, WALL_HEIGHT } from './geometry.js'

// How far the lifted hand hovers over the stack below it.
export const HAND_HOVER = 22

// How tall a stack stands: its stones, and on top a flat stone, a wall or a capstone.
// With a cap, a taller stack is drawn as tall as the cap.
export function stackHeight(
    size: BoardSize,
    pieces: readonly number[],
    wall: boolean,
    cap?: number
): number {
    const top = pieces.at(-1)
    if (top === undefined) return 0
    const topHeight = isCapstone(size, top) ? CAPSTONE_HEIGHT : wall ? WALL_HEIGHT : STONE_THICKNESS
    const below = cap === undefined ? pieces.length - 1 : Math.min(pieces.length, cap) - 1
    return below * STACK_STEP + topHeight
}
