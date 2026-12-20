import {
    BASE_DEPTH,
    BoardView,
    pathOf,
    RIM_HEIGHT,
    RIM_WIDTH,
    WATER_LEVEL,
    type Point
} from './view.js'
import { lightOf } from './pieces.js'

// The board's pictures (boardLooks.ts) by name, for one size of board.
export function boardLookNames(n: number) {
    return {
        water: `board-water-${n}`,
        coping: `board-coping-${n}`,
        far: `board-far-${n}`,
        near: `board-near-${n}`
    }
}

// A picture `width` by `height` placed by the affine map taking its corners to three points on
// screen; `clip` cuts it to a shape on screen.
export type Placed = {
    name: string
    width: number
    height: number
    transform: string
    clip?: string
}

// The pictures are drawn at about LOOK_PX to a square, and laid out at that size before the
// matrix maps them onto the board. Laid out one unit square instead, a picture stretched by
// hundreds would move by whole pixels as Firefox rounds it afresh at each repaint: the near
// wall's face slid in and out at the board's corner as tiles were placed.
const LOOK_PX = 128

// The offset goes in a translate() of its own: Firefox 140 leaves a matrix()'s offset out of the
// CSS zoom the board is drawn under, and would draw the picture off the grid. `along` and
// `deep` are the picture's extent in squares.
function placed(
    name: string,
    origin: Point,
    across: Point,
    down: Point,
    along: number,
    deep: number
): Placed {
    const width = Math.round(along * LOOK_PX)
    const height = Math.round(deep * LOOK_PX)
    const m = [
        (across.x - origin.x) / width,
        (across.y - origin.y) / width,
        (down.x - origin.x) / height,
        (down.y - origin.y) / height
    ]
    return {
        name,
        width,
        height,
        transform: `translate(${origin.x.toFixed(2)} ${origin.y.toFixed(2)}) matrix(${m.map((v) => v.toFixed(6)).join(' ')} 0 0)`
    }
}

// A picture drawn square to the screen over the plan's square from `from` to `to` on both axes,
// `height` up: whichever way the board is turned, its top left corner goes to the screen's.
function onScreen(view: BoardView, name: string, from: number, to: number, height: number) {
    const corners = [
        view.at(from, from, height),
        view.at(to, from, height),
        view.at(to, to, height),
        view.at(from, to, height)
    ]
    const left = Math.min(...corners.map((p) => p.x))
    const right = Math.max(...corners.map((p) => p.x))
    const top = Math.min(...corners.map((p) => p.y))
    const bottom = Math.max(...corners.map((p) => p.y))
    const side = to - from
    return placed(
        name,
        { x: left, y: top },
        { x: right, y: top },
        { x: left, y: bottom },
        side,
        side
    )
}

// The board as one view shows it: the lagoon in its stone walls, the grid on the water, and the
// board's shadow on the table. The water stands WATER_LEVEL up; the coping is level with the
// tiles' tops.
export type BoardShapes = {
    // The far wall's face, down to the lagoon's bed, drawn before the water.
    under: Placed[]
    water: Placed
    grid: string
    // The water the far and left walls shade, beyond what the sun sees over them.
    wallShadow: string
    // The coping, drawn before the pieces; its near strip and the board's near side again after.
    behind: Placed[]
    inFront: Placed[]
    shadow: string
}

export function boardShapes(view: BoardView): BoardShapes {
    const n = view.side
    const r = RIM_WIDTH
    const names = boardLookNames(n)
    const water = onScreen(view, names.water, 0, n, WATER_LEVEL)
    const coping = onScreen(view, names.coping, -r, n + r, RIM_HEIGHT)

    const above = RIM_HEIGHT - WATER_LEVEL
    const light = lightOf(view)
    const t = { x: (light.x / light.z) * above, y: (light.y / light.z) * above }
    const lit = [Math.max(0, -t.x), Math.min(n, n - t.x), Math.max(0, -t.y), Math.min(n, n - t.y)]
    const level = (x: number, y: number) => view.at(x, y, WATER_LEVEL)
    const wallShadow = `${pathOf([level(0, 0), level(n, 0), level(n, n), level(0, n)])} ${pathOf([
        level(lit[0], lit[2]),
        level(lit[1], lit[2]),
        level(lit[1], lit[3]),
        level(lit[0], lit[3])
    ])}`

    const lines: string[] = []
    for (let k = 1; k < n; k += 1) {
        lines.push(segment(level(k, 0), level(k, n)), segment(level(0, k), level(n, k)))
    }
    const grid = lines.join(' ')

    const shadowAt = (grow: number) =>
        pathOf([
            view.at(-r - grow, -r - grow, -BASE_DEPTH),
            view.at(n + r + grow, -r - grow, -BASE_DEPTH),
            view.at(n + r + grow, n + r + grow, -BASE_DEPTH),
            view.at(-r - grow, n + r + grow, -BASE_DEPTH)
        ])
    const shadow = shadowAt(0.05)

    const under: Placed[] = []
    const behind: Placed[] = [coping]
    const inFront: Placed[] = []
    if (view.flat) return { under, water, grid, wallShadow, behind, inFront, shadow }

    const corners = [
        [0, 0],
        [n, 0],
        [n, n],
        [0, n]
    ]
    const edges = [0, 1, 2, 3].map((i) => {
        const a = corners[i]
        const b = corners[(i + 1) % 4]
        return { a, b, y: (view.at(a[0], a[1]).y + view.at(b[0], b[1]).y) / 2 }
    })
    const far = edges.reduce((best, edge) => (edge.y < best.y ? edge : best))
    const near = edges.reduce((best, edge) => (edge.y > best.y ? edge : best))
    const byX = (p: number[], q: number[]) => view.at(p[0], p[1]).x - view.at(q[0], q[1]).x
    // The far wall's face over the water, down to the bed.
    const [fa, fb] = [far.a, far.b].sort(byX)
    under.push(
        placed(
            names.far,
            view.at(fa[0], fa[1], RIM_HEIGHT),
            view.at(fb[0], fb[1], RIM_HEIGHT),
            view.at(fa[0], fa[1], 0),
            n,
            RIM_HEIGHT
        )
    )
    // The near strip of coping again over the pieces, and the board's near side down to the
    // table.
    const grow = (p: number[]) => p.map((v) => (v < n / 2 ? -r : n + r))
    const [na, nb] = [near.a, near.b].map(grow).sort(byX)
    const [ia, ib] = [near.a, near.b].sort(byX)
    const strip = pathOf([
        view.at(na[0], na[1], RIM_HEIGHT),
        view.at(nb[0], nb[1], RIM_HEIGHT),
        view.at(ib[0], ib[1], RIM_HEIGHT),
        view.at(ia[0], ia[1], RIM_HEIGHT)
    ])
    inFront.push({ ...coping, clip: strip })
    inFront.push(
        placed(
            names.near,
            view.at(na[0], na[1], RIM_HEIGHT),
            view.at(nb[0], nb[1], RIM_HEIGHT),
            view.at(na[0], na[1], -BASE_DEPTH),
            n + 2 * r,
            RIM_HEIGHT + BASE_DEPTH
        )
    )
    return { under, water, grid, wallShadow, behind, inFront, shadow }
}

function segment(a: Point, b: Point): string {
    return `M${a.x.toFixed(2)} ${a.y.toFixed(2)} L${b.x.toFixed(2)} ${b.y.toFixed(2)}`
}
