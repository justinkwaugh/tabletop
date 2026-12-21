// The tatami the board stands on: rows of rush running across, each a little rounded and its own
// shade, and pairs of warp threads down the mat where the rows dip. Only scripts/render-looks.mjs
// runs this, through the /looks page: a seamless tile for the top-down view, and for the tilted view
// the mat as each board sees it, in the board's perspective. components/tableView.ts lays them
// under the board.
import { BOARD_THICKNESS, riseOf, type Box, type BoardView } from './geometry.js'
import type { Bitmap } from './light.js'
import { seededRandom } from './random.js'

// The tile, square, in board units, and its pixels to a unit.
export const TATAMI_TILE = 720
export const TATAMI_PIXELS = 1.5
// One row of rush across, and the warp threads' pairs, in board units: a board some 40 cm across
// makes a row about 2.5 mm and the pairs some 4 cm apart.
const ROW = 4.5
const WARP = 72
// The mat's colour, its shade at the edges of the images the tilted view sees, and how strongly the
// weave shows.
export const TATAMI_COLOR = '#bfbd84'
export const TATAMI_DEEP = '#a9a670'
const DEPTH = 0.06
// The tilted view's image reaches this many of the board's half widths from its middle, at one
// pixel to a unit, fading into TATAMI_DEEP at its edges.
const REACH = { x: 3, y: 2.4 }
const SEEN_PIXELS = 1
const FADE = 0.12

const hex = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))

// Value noise over the tile's [0, 1) square that wraps at its edges, with `across` by `down`
// lattice cells: more cells one way makes streaks running the other.
function tileNoise(seed: number, across: number, down: number) {
    const random = seededRandom(seed)
    const values = Array.from({ length: across * down }, () => random())
    const at = (x: number, y: number) => values[(y % down) * across + (x % across)]
    const fade = (t: number) => t * t * (3 - 2 * t)
    return (u: number, v: number) => {
        const x = u * across
        const y = v * down
        const x0 = Math.floor(x)
        const y0 = Math.floor(y)
        const fx = fade(x - x0)
        const fy = fade(y - y0)
        const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx
        const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx
        return top + (bottom - top) * fy - 0.5
    }
}

// The tile seen straight down, its top left at the board's middle.
export function renderTatamiTile(): Bitmap {
    const rows = TATAMI_TILE / ROW
    const tone = seededRandom(5)
    const tones = Array.from({ length: rows }, () => tone() * 2 - 1)
    const streak = tileNoise(9, 48, rows)
    const patch = tileNoise(13, 4, 4)
    const thread = 2.7
    const size = TATAMI_TILE * TATAMI_PIXELS
    const data = new Uint8ClampedArray(size * size * 4)
    const [r, g, b] = hex(TATAMI_COLOR)
    for (let row = 0; row < size; row++) {
        for (let column = 0; column < size; column++) {
            const x = (column + 0.5) / TATAMI_PIXELS
            const y = (row + 0.5) / TATAMI_PIXELS
            const u = x / TATAMI_TILE
            const v = y / TATAMI_TILE
            const index = Math.floor(y / ROW)
            const within = (y % ROW) / ROW
            const round = -Math.pow(2 * within - 1, 2) * 0.6
            const across = x % WARP
            const dip = across < thread || (across > thread * 2 && across < thread * 3) ? -0.9 : 0
            const value =
                (round + tones[index] * 0.35 + streak(u, v) * 0.9 + dip + patch(u, v) * 0.3) *
                DEPTH *
                255
            const at = (row * size + column) * 4
            data[at] = r + value
            data[at + 1] = g + value
            data[at + 2] = b + value
            data[at + 3] = 255
        }
    }
    return { x: 0, y: 0, width: size, height: size, data }
}

// Where the tilted view's image of the mat lies, in the view's units: round the board's middle.
export function tatamiBox(view: BoardView): Box {
    const half = view.woodBox.width / 2
    const middle = { x: view.woodBox.x + half, y: view.woodBox.y + view.woodBox.height / 2 }
    return {
        x: middle.x - REACH.x * half,
        y: middle.y - REACH.y * half,
        width: 2 * REACH.x * half,
        height: 2 * REACH.y * half
    }
}

// The mat as `view` sees it, the board's thickness below the board's top: each pixel looks up the
// spot of the mat it shows in the tile, sampled four times.
export function renderTatamiSeen(view: BoardView, tile: Bitmap): Bitmap {
    const box = tatamiBox(view)
    const width = Math.ceil(box.width * SEEN_PIXELS)
    const height = Math.ceil(box.height * SEEN_PIXELS)
    const data = new Uint8ClampedArray(width * height * 4)
    const { tilt, distance } = view
    const rise = riseOf(tilt)
    const h = -BOARD_THICKNESS
    const deep = hex(TATAMI_DEEP)
    const color = [0, 0, 0]
    // Adds a quarter of the tile's colour at (x, y) in board units to `color`, read between its
    // four nearest pixels.
    const sample = (x: number, y: number) => {
        const u = (((x * TATAMI_PIXELS) % tile.width) + tile.width) % tile.width
        const v = (((y * TATAMI_PIXELS) % tile.height) + tile.height) % tile.height
        const u0 = Math.floor(u)
        const v0 = Math.floor(v)
        const u1 = (u0 + 1) % tile.width
        const v1 = (v0 + 1) % tile.height
        const fu = u - u0
        const fv = v - v0
        const weights = [
            [(v0 * tile.width + u0) * 4, (1 - fu) * (1 - fv)],
            [(v0 * tile.width + u1) * 4, fu * (1 - fv)],
            [(v1 * tile.width + u0) * 4, (1 - fu) * fv],
            [(v1 * tile.width + u1) * 4, fu * fv]
        ]
        for (const [at, weight] of weights) {
            color[0] += (tile.data[at] * weight) / 4
            color[1] += (tile.data[at + 1] * weight) / 4
            color[2] += (tile.data[at + 2] * weight) / 4
        }
    }
    // Inverting geometry.ts's projection for a point at height h, X = x s, Y = (y tilt - h rise) s,
    // s = D / (D - y rise - h tilt): a screen row shows one row of the mat, at one scale.
    const unproject = (Y: number) => {
        if (!Number.isFinite(distance)) return { y: (Y + h * rise) / tilt, s: 1 }
        const y = (Y * distance - Y * h * tilt + distance * h * rise) / (distance * tilt + Y * rise)
        return { y, s: distance / (distance - y * rise - h * tilt) }
    }
    const offsets = [0.25, 0.75]
    for (let row = 0; row < height; row++) {
        const lines = offsets.map((oy) => unproject(box.y + (row + oy) / SEEN_PIXELS))
        const ey = Math.min(row, height - 1 - row) / (height * FADE)
        for (let column = 0; column < width; column++) {
            color[0] = color[1] = color[2] = 0
            for (const { y, s } of lines) {
                for (const ox of offsets) sample((box.x + (column + ox) / SEEN_PIXELS) / s, y)
            }
            const ex = Math.min(column, width - 1 - column) / (width * FADE)
            const f0 = Math.min(1, ex, ey)
            const f = f0 * f0 * (3 - 2 * f0)
            const at = (row * width + column) * 4
            for (let channel = 0; channel < 3; channel++) {
                data[at + channel] = deep[channel] + (color[channel] - deep[channel]) * f
            }
            data[at + 3] = 255
        }
    }
    return { x: box.x, y: box.y, width, height, data }
}
