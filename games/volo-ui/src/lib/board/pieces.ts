import { DISC_THICKNESS, PEBBLE_THICKNESS, type BoardView } from './geometry.js'
import { PIECE_LOOKS, type PieceLook } from './pieceLooks.js'

// A bird is a pebble, pointing the way it last flew, or, with the Discs toggle, a plain disc as
// in the nestorgames edition. Both are pre-rendered (scripts/render-looks.mjs).

// The look of a piece, or of its shadow, seen in the board's view; `heading` is the way a pebble
// points, a direction index clockwise from north as the board is turned.
export function pieceLook(
    discs: boolean,
    view: BoardView,
    tone: 'yellow' | 'blue' | 'shadow',
    heading: number
): PieceLook {
    const viewName = view.tilt === 1 ? 'flat' : 'tilted'
    return PIECE_LOOKS[discs ? `${viewName}-disc-${tone}` : `${viewName}-pebble-${tone}-${heading}`]
}

// How high the piece's top stands, for marks on it.
export function pieceHeight(discs: boolean): number {
    return discs ? DISC_THICKNESS : PEBBLE_THICKNESS
}
