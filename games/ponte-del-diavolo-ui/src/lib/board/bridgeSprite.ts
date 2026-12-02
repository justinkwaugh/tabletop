import type { Square } from '@tabletop/ponte-del-diavolo'
import type { BoardView, Box } from './view.js'
import { bridgeBox, bridgeLook } from './bridgeShape.js'
import { viewKey } from './tileSprite.js'

// A bridge as the board shows it: one picture for each way a bridge can run and each way the
// board is seen (scripts/render-looks.mjs, from the /looks page), moved into place. A bridge
// looks the same from either end, so each runs one way: towards larger columns, or straight up
// a column.

// The bridges' runs, as the far end's offset from the near end.
export const BRIDGE_RUNS: readonly { dx: number; dy: number }[] = [
    { dx: 2, dy: -2 },
    { dx: 2, dy: -1 },
    { dx: 2, dy: 0 },
    { dx: 2, dy: 1 },
    { dx: 2, dy: 2 },
    { dx: 1, dy: 2 },
    { dx: 0, dy: 2 },
    { dx: -1, dy: 2 }
]

// The square each run's picture is drawn from, so every square it spans is on the board.
export const DRAWN_FROM: Square = { column: 2, row: 2 }

// A bridge's ends, the near one first.
function ordered(a: Square, b: Square): [Square, Square] {
    const dx = b.column - a.column
    const dy = b.row - a.row
    return BRIDGE_RUNS.some((run) => run.dx === dx && run.dy === dy) ? [a, b] : [b, a]
}

function runName({ dx, dy }: { dx: number; dy: number }): string {
    const sign = (n: number) => (n < 0 ? `m${-n}` : `p${n}`)
    return `${sign(dx)}${sign(dy)}`
}

export function bridgeName(run: { dx: number; dy: number }, view: BoardView): string {
    return `bridge-${runName(run)}-${viewKey(view)}`
}

// Each run's picture box and shadow as drawn from DRAWN_FROM, worked out once for each view.
const FRAMES = new Map<string, { box: Box; shadow: string }>()

function frameOf(run: { dx: number; dy: number }, view: BoardView) {
    const key = `${bridgeName(run, view)}-${view.side}`
    let frame = FRAMES.get(key)
    if (frame === undefined) {
        const to = { column: DRAWN_FROM.column + run.dx, row: DRAWN_FROM.row + run.dy }
        const look = bridgeLook(view, DRAWN_FROM, to)
        frame = { box: bridgeBox(view, look.faces), shadow: look.shadow }
        FRAMES.set(key, frame)
    }
    return frame
}

// The bridge between two squares: its picture's name and box on the board, and its shadow on
// the water, with the shift that moves the shadow into place.
export function bridgeAt(view: BoardView, a: Square, b: Square) {
    const [near, far] = ordered(a, b)
    const run = { dx: far.column - near.column, dy: far.row - near.row }
    const frame = frameOf(run, view)
    const drawn = view.at(DRAWN_FROM.column, DRAWN_FROM.row)
    const here = view.at(near.column, near.row)
    const shift = { x: here.x - drawn.x, y: here.y - drawn.y }
    return {
        name: bridgeName(run, view),
        box: { ...frame.box, x: frame.box.x + shift.x, y: frame.box.y + shift.y },
        shadow: frame.shadow,
        shift
    }
}
