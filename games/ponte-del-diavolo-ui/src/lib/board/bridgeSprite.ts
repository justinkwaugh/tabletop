import type { Square } from '@tabletop/ponte-del-diavolo'
import { pathOf, type BoardView } from './view.js'
import { bridgeLook, bridgeShadow, bridgeShadowOnTops } from './bridgeShape.js'
import { BRIDGE_BOXES } from './bridgeBoxes.js'
import { viewKey } from './tileSprite.js'

// A bridge as the board shows it: a picture (scripts/render-looks.mjs, from the /looks page)
// moved into place. A bridge looks the same from either end, so each runs one way: towards
// larger columns, or straight up a column. Its picture depends only on how it lies on screen,
// its run turned with the board, so a turned board's bridges share the pictures of others; its
// box, measured from its near end, is kept for each run and each way the board is seen.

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

type Run = { dx: number; dy: number }

// The run as the board turned `view.quarterTurns` shows it, from near end to far end.
function turned(run: Run, view: BoardView): Run {
    let { dx, dy } = run
    for (let turn = 0; turn < view.quarterTurns; turn += 1) [dx, dy] = [dy, -dx]
    return { dx, dy }
}

function tiltOf(view: BoardView): string {
    return view.flat ? 'flat' : 'tilt'
}

// The picture of a bridge running `run` on the board seen as `view`: one for each way a
// bridge can lie on screen, its near end first, in each tilt.
export function bridgeName(run: Run, view: BoardView): string {
    return `bridge-${runName(turned(run, view))}-${tiltOf(view)}`
}

// The glow round it, which looks the same from either end.
export function bridgeGlowName(run: Run, view: BoardView): string {
    const { dx, dy } = turned(run, view)
    const one = BRIDGE_RUNS.some((other) => other.dx === dx && other.dy === dy)
    return `glow-bridge-${runName(one ? { dx, dy } : { dx: -dx, dy: -dy })}-${tiltOf(view)}`
}

// The key of its box in BRIDGE_BOXES.
export function bridgeBoxKey(run: Run, view: BoardView): string {
    return `${runName(run)}-${viewKey(view)}`
}

// The squares beside a diagonal bridge's ends, whose corners its sides pass over: the board
// draws the bridge after any tile there.
export function besideEnds(near: Square, far: Square): Square[] {
    const dx = Math.sign(far.column - near.column)
    const dy = Math.sign(far.row - near.row)
    if (Math.abs(far.column - near.column) !== 2 || Math.abs(far.row - near.row) !== 2) return []
    return [
        { column: near.column + dx, row: near.row },
        { column: near.column, row: near.row + dy },
        { column: far.column - dx, row: far.row },
        { column: far.column, row: far.row - dy }
    ]
}

// The bridge between two squares: its picture's and its glow's names and its box on the board,
// its shadow on the water and at the level of the tiles' tops, and the squares beside its ends
// that its sides pass over.
export function bridgeAt(view: BoardView, a: Square, b: Square) {
    const [near, far] = ordered(a, b)
    const run = { dx: far.column - near.column, dy: far.row - near.row }
    const box = BRIDGE_BOXES[bridgeBoxKey(run, view)]
    const here = view.at(near.column, near.row)
    return {
        name: bridgeName(run, view),
        glow: bridgeGlowName(run, view),
        box: { ...box, x: box.x + here.x, y: box.y + here.y },
        shadow: bridgeShadow(view, near, far),
        onTops: bridgeShadowOnTops(view, near, far),
        beside: besideEnds(near, far)
    }
}

// The outline of the bridge between two squares as the board shows it: the faces it is built
// of, each wound the same way on screen, so filled together under the nonzero rule they cover
// its picture once, the water under its arch left open.
export function bridgeSilhouette(view: BoardView, a: Square, b: Square): string {
    const [near, far] = ordered(a, b)
    return bridgeLook(view, near, far)
        .faces.map((face) => {
            const points = face.corners.map((corner) => view.at(corner.x, corner.y, corner.z))
            const area = points.reduce((sum, p, i) => {
                const q = points[(i + 1) % points.length]
                return sum + p.x * q.y - q.x * p.y
            }, 0)
            return pathOf(area < 0 ? points.toReversed() : points)
        })
        .join('')
}
