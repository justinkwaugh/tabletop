import type { BoardView } from './geometry.js'
import { PIECE_LOOKS, type PieceLook } from './pieceLooks.js'

// A bird is a pebble, pointing the way it last flew, pre-rendered onto the looks' sheet
// (scripts/render-looks.mjs).

// A pebble's body has a look every TURN_STEP degrees, so it turns smoothly as it takes off; its
// shadow has one for each of the six ways only.
export const TURN_STEP = 15
const TURNS = 360 / TURN_STEP
const STEPS_PER_HEADING = 60 / TURN_STEP

// The look of a piece, or of its shadow, seen in the board's view; `heading` is the way a pebble
// points, a direction index clockwise from north as the board is turned.
export function pieceLook(
    view: BoardView,
    tone: 'yellow' | 'blue' | 'shadow',
    heading: number
): PieceLook {
    return tone === 'shadow'
        ? PIECE_LOOKS[`tilted-pebble-shadow-${heading}`]
        : turnLook(view, tone, heading * STEPS_PER_HEADING)
}

// A pebble's body turned `turn` steps of TURN_STEP clockwise from north.
export function turnLook(view: BoardView, tone: 'yellow' | 'blue', turn: number): PieceLook {
    const step = ((Math.round(turn) % TURNS) + TURNS) % TURNS
    return PIECE_LOOKS[`tilted-pebble-${tone}-${step}`]
}
