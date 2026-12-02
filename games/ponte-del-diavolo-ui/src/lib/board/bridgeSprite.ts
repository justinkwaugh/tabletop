import type { Square } from '@tabletop/ponte-del-diavolo'
import type { BoardView } from './view.js'
import { bridgeShadow } from './bridgeShape.js'
import { BRIDGE_BOXES } from './bridgeBoxes.js'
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

// The bridge between two squares: its picture's name and box on the board, and its shadow on
// the water.
export function bridgeAt(view: BoardView, a: Square, b: Square) {
    const [near, far] = ordered(a, b)
    const run = { dx: far.column - near.column, dy: far.row - near.row }
    const name = bridgeName(run, view)
    const box = BRIDGE_BOXES[name]
    const here = view.at(near.column, near.row)
    return {
        name,
        box: { ...box, x: box.x + here.x, y: box.y + here.y },
        shadow: bridgeShadow(view, near, far)
    }
}
