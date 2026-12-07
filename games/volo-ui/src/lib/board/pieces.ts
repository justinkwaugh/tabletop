import { DISC_THICKNESS, PEBBLE_THICKNESS, type BoardView } from './geometry.js'
import { PIECE_LOOKS, type PieceLook } from './pieceLooks.js'

// A bird is a pebble, pointing the way it last flew, or, with the Discs toggle, a plain disc as
// in the nestorgames edition. Both are pre-rendered (scripts/render-looks.mjs).

// A pebble's body has a look every TURN_STEP degrees, so it turns smoothly as it takes off; its
// shadow has one for each of the six ways only.
export const TURN_STEP = 15
const TURNS = 360 / TURN_STEP
const STEPS_PER_HEADING = 60 / TURN_STEP

// The look of a piece, or of its shadow, seen in the board's view; `heading` is the way a pebble
// points, a direction index clockwise from north as the board is turned.
export function pieceLook(
    discs: boolean,
    view: BoardView,
    tone: 'yellow' | 'blue' | 'shadow',
    heading: number
): PieceLook {
    if (discs) return PIECE_LOOKS[`${viewName(view)}-disc-${tone}`]
    return tone === 'shadow'
        ? PIECE_LOOKS[`${viewName(view)}-pebble-shadow-${heading}`]
        : turnLook(view, tone, heading * STEPS_PER_HEADING)
}

// A pebble's body turned `turn` steps of TURN_STEP clockwise from north.
export function turnLook(view: BoardView, tone: 'yellow' | 'blue', turn: number): PieceLook {
    const step = ((Math.round(turn) % TURNS) + TURNS) % TURNS
    return PIECE_LOOKS[`${viewName(view)}-pebble-${tone}-${step}`]
}

// Every turned look of a pebble's body in the view, to load before the first turn.
export function turnLooks(view: BoardView): PieceLook[] {
    return (['yellow', 'blue'] as const).flatMap((tone) =>
        Array.from({ length: TURNS }, (_, turn) => turnLook(view, tone, turn))
    )
}

function viewName(view: BoardView): string {
    return view.tilt === 1 ? 'flat' : 'tilted'
}

// How high the piece's top stands, for marks on it.
export function pieceHeight(discs: boolean): number {
    return discs ? DISC_THICKNESS : PEBBLE_THICKNESS
}
