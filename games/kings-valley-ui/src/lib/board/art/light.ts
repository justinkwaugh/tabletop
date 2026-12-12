import { normalize } from './noise.js'

// The sun as the screen sees it, whichever way the board is turned: to the left and beyond the
// board, high up. x runs right, y towards you and z up, as the looks are drawn.
export const SUN = normalize({ x: -0.45, y: -0.35, z: 0.82 })

// Pixels to a board unit in the saved looks: the board's top, and the pieces, which show closer.
export const BOARD_PIXELS = 4
export const PIECE_PIXELS = 5
