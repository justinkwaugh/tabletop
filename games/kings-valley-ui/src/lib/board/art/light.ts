import { normalize, type Rgb, type Vec } from './noise.js'
import { TILT } from '../view.js'

// The sun as the screen sees it, whichever way the board is turned: to the left and beyond the
// board, high up. x runs right, y towards you and z up, as the looks are drawn.
export const SUN = normalize({ x: -0.45, y: -0.35, z: 0.82 })
// The light's frame: x right, y towards the viewer, z up; the plan's y runs away.
const VIEW = normalize({ x: 0, y: Math.sqrt(1 - TILT * TILT), z: TILT })
// Halfway between the sun and the eye: a polished face turned to it catches the sun's glint.
const HALF = normalize({ x: SUN.x + VIEW.x, y: SUN.y + VIEW.y, z: SUN.z + VIEW.z })
export const WHITE: Rgb = [1, 1, 1]
// The sky a board's polished faces mirror.
export const BOARD_SKY: Rgb = [0.6, 0.68, 0.78]

export const sunOn = (n: Vec) => Math.max(0, n.x * HALF.x + n.y * HALF.y + n.z * HALF.z)

// Pixels to a board unit in the saved looks: the board's top, and the pieces, which show closer.
export const BOARD_PIXELS = 4
export const PIECE_PIXELS = 5
