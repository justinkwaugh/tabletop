// The board's pictures, lit by the same sun as the pieces: the floor of a jungle temple, its
// flagstones in two stones like a chequer, moss in the joints, inside a border of carved blocks;
// the face of its plinth; and its shadow on the table. Each is drawn square to the screen, so one
// picture serves every way the board is turned but for the chequer, which a quarter turn swaps.
// Only the /looks page runs this; rerun `pnpm run render-looks` after changing it.
import { SIDE } from '@tabletop/amazons'
import {
    cellular,
    clamp,
    fractal2,
    linear,
    mix,
    noise2,
    random,
    rasterOf,
    scale,
    smoothstep,
    type Raster,
    type Rgb
} from './noise.js'
import { SUN } from './light.js'
import { BOARD_DEPTH, RIM_WIDTH } from '../view.js'

const STONE = {
    pale: linear('#b4a585'),
    paleDeep: linear('#998a6b'),
    dark: linear('#66705a'),
    darkDeep: linear('#4f5847'),
    rim: linear('#8c7f66'),
    rimDeep: linear('#6e634f'),
    moss: linear('#4d6a2a'),
    mossDeep: linear('#2f4519'),
    dirt: linear('#3b3125'),
    lichen: linear('#b9b77e')
}
const WHITE: Rgb = [1, 1, 1]

const swell = fractal2(noise2(3), 5)
const grain = fractal2(noise2(17), 4)
const mossy = fractal2(noise2(23), 4)
const wobble = fractal2(noise2(41), 3)
const pits = cellular(57)
const lichenSpots = fractal2(noise2(61), 3)

// Where a point of the plan lies: on a flagstone, in a joint, or on the border.
type Spot = {
    // The stone's own seed, and whether it is a dark one.
    seed: number
    dark: boolean
    border: boolean
    // How far inside its stone the point is, from the nearest joint, in squares.
    inside: number
    // The point's height above the joints' floor.
    height: number
}

const JOINT = 0.026
const BEVEL = 0.08
const DEPTH = 0.035

// A worn stone's surface: a bevel up from the joint, a gentle swell and tilt of its own, grain
// and shallow pits.
function stoneHeight(x: number, y: number, inside: number, seed: number): number {
    const joint = JOINT + (wobble(x * 3, y * 3) - 0.5) * 0.018
    if (inside < joint) return 0
    const bevel = smoothstep(joint, joint + BEVEL, inside)
    const tiltX = (random(seed, 1) - 0.5) * 0.012
    const tiltY = (random(seed, 2) - 0.5) * 0.012
    const pit = pits(x * 7 + seed, y * 7)
    const dent = (1 - smoothstep(0.0, 0.18, pit.near)) * 0.006
    return (
        DEPTH * bevel +
        tiltX * (x % 1) +
        tiltY * (y % 1) +
        (swell(x * 1.4 + seed, y * 1.4) - 0.5) * 0.012 * bevel +
        (grain(x * 18, y * 18) - 0.5) * 0.003 -
        dent * bevel
    )
}

function spotAt(x: number, y: number, parity: number): Spot {
    const n = SIDE
    const r = RIM_WIDTH
    if (x >= 0 && x < n && y >= 0 && y < n) {
        const i = Math.floor(x)
        const j = Math.floor(y)
        const inside = Math.min(x - i, i + 1 - x, y - j, j + 1 - y)
        const seed = i * 31 + j * 17 + 5
        return {
            seed,
            dark: (i + j + parity) % 2 === 1,
            border: false,
            inside,
            height: stoneHeight(x, y, inside, seed)
        }
    }
    // The border: a block to each square along a side, and one at each corner.
    const out = Math.max(-x, x - n, -y, y - n)
    const corner = (x < 0 || x >= n) && (y < 0 || y >= n)
    let inside: number
    let seed: number
    if (corner) {
        const cx = x < 0 ? x + r : x - n
        const cy = y < 0 ? y + r : y - n
        inside = Math.min(cx, r - cx, cy, r - cy)
        seed = 900 + (x < 0 ? 1 : 2) * 7 + (y < 0 ? 1 : 2)
    } else {
        const along = x < 0 || x >= n ? y : x
        const k = Math.floor(along)
        const across = x < 0 ? x + r : x >= n ? x - n : y < 0 ? y + r : y - n
        inside = Math.min(along - k, k + 1 - along, across, r - across)
        seed = 500 + k * 11 + (x < 0 ? 0 : x >= n ? 1 : y < 0 ? 2 : 3) * 101
    }
    let height = stoneHeight(x, y, inside, seed)
    // The outer edge rounds down to the plinth's face.
    height -= 0.05 * smoothstep(r - 0.1, r, out) ** 2
    // Two grooves cut along the border frame the carved letters.
    for (const line of [0.1, r - 0.12]) {
        const into = 1 - Math.abs(out - line) / 0.014
        if (into > 0 && inside > JOINT) height -= 0.01 * into
    }
    // A carved ring on each corner block.
    if (corner) {
        const cx = (x < 0 ? x + r : x - n) - r / 2
        const cy = (y < 0 ? y + r : y - n) - r / 2
        const ring = 1 - Math.abs(Math.hypot(cx, cy) - 0.15) / 0.018
        const dot = 1 - Math.hypot(cx, cy) / 0.045
        if (ring > 0) height -= 0.012 * ring
        if (dot > 0) height -= 0.012 * dot
    }
    return { seed, dark: false, border: true, inside, height }
}

function stoneColor(x: number, y: number, spot: Spot): Rgb {
    const joint = JOINT + (wobble(x * 3, y * 3) - 0.5) * 0.018
    const base = spot.border
        ? mix(STONE.rim, STONE.rimDeep, swell(x * 2 + 40, y * 2))
        : spot.dark
          ? mix(STONE.dark, STONE.darkDeep, swell(x * 1.3 + spot.seed, y * 1.3) * 0.7)
          : mix(STONE.pale, STONE.paleDeep, swell(x * 1.3 + spot.seed, y * 1.3) * 0.7)
    let color = scale(base, 0.9 + grain(x * 30, y * 30) * 0.2 + (random(spot.seed, 3) - 0.5) * 0.08)
    // Pale lichen blooms on the stone.
    const lichen = smoothstep(0.7, 0.78, lichenSpots(x * 3.1 + spot.seed, y * 3.1))
    color = mix(color, STONE.lichen, lichen * 0.18)
    // Moss fills the joints and creeps out over the stones' edges.
    const creep = mossy(x * 5, y * 5)
    const moss = Math.max(
        spot.inside < joint ? 1 : 0,
        (1 - smoothstep(joint, joint + 0.06 + creep * 0.07, spot.inside)) *
            smoothstep(0.42, 0.6, creep)
    )
    const mossColor = mix(STONE.mossDeep, STONE.moss, mossy(x * 21, y * 21))
    color = mix(
        color,
        spot.inside < joint ? mix(STONE.dirt, mossColor, creep) : mossColor,
        moss * 0.92
    )
    return color
}

function lit(color: Rgb, nx: number, ny: number, occluded: number): Rgb {
    const length = Math.hypot(nx, ny, 1)
    const facing = (nx * SUN.x + ny * SUN.y + SUN.z) / length
    const s = facing / SUN.z - 1 - occluded
    return s >= 0
        ? mix(color, WHITE, Math.min(0.5, s * 0.6))
        : mix(color, scale(color, 0.32), Math.min(1, -s * 1.1))
}

// The board's top, the border included, square to the screen: x right and y towards you, from
// the border's far left corner, `pixels` to a square. `parity` 1 swaps the chequer, for the board
// turned a quarter.
export function drawBoardTop(parity: number, pixels: number): Raster {
    const r = RIM_WIDTH
    const span = SIDE + 2 * r
    const size = Math.round(span * pixels)
    const e = 0.5 / pixels
    return rasterOf(size, size, 0, 0, (i, j) => {
        const x = -r + (i + 0.5) / pixels
        const y = -r + (j + 0.5) / pixels
        const spot = spotAt(x, y, parity)
        const dx = (spotAt(x + e, y, parity).height - spotAt(x - e, y, parity).height) / (2 * e)
        const dy = (spotAt(x, y + e, parity).height - spotAt(x, y - e, parity).height) / (2 * e)
        const occluded = clamp((DEPTH - spot.height) / DEPTH) * 0.35
        return [lit(stoneColor(x, y, spot), -dx, -dy, occluded), 1]
    })
}

// The plinth's near face below the border's edge, as the tilted view sees it: courses of blocks,
// in the shade, moss hanging from the top and earth along the foot.
export function drawBoardFace(rise: number, pixels: number): Raster {
    const span = SIDE + 2 * RIM_WIDTH
    const width = Math.round(span * pixels)
    const height = Math.max(1, Math.round(BOARD_DEPTH * rise * pixels))
    return rasterOf(width, height, 0, 0, (i, j) => {
        const x = (i + 0.5) / pixels
        const down = (j + 0.5) / pixels / rise
        const course = down < BOARD_DEPTH * 0.5 ? 0 : 1
        const offset = course === 0 ? 0 : 0.5
        const along = x + offset
        const k = Math.floor(along)
        const inside = Math.min(along - k, k + 1 - along, Math.abs(down - BOARD_DEPTH * 0.5))
        const seed = 300 + k * 7 + course * 50
        let color = mix(STONE.rim, STONE.rimDeep, swell(x * 2, down * 2 + course * 9))
        color = scale(color, 0.88 + grain(x * 30, down * 30) * 0.24 + (random(seed, 4) - 0.5) * 0.1)
        const joint = inside < 0.022
        if (joint) color = mix(STONE.dirt, STONE.mossDeep, mossy(x * 9, down * 9))
        // Moss hangs in tongues from the top edge.
        const hang = 0.04 + mossy(x * 4, 3) * 0.1
        color = mix(color, STONE.moss, (1 - smoothstep(hang * 0.6, hang, down)) * 0.8)
        // Earth splashed up along the foot.
        color = mix(color, STONE.dirt, smoothstep(BOARD_DEPTH * 0.7, BOARD_DEPTH, down) * 0.55)
        // The face looks away from the sun.
        const shade = 0.55 - (joint ? 0.12 : 0) - smoothstep(0, 0.03, down) * 0.05
        return [scale(color, shade), 1]
    })
}

// The board's shadow on the table, cast away from the sun, as a picture of the plan the size of
// the board with room round it.
export const SHADOW_ROOM = 1.2
export function drawBoardShadow(pixels: number): Raster {
    const r = RIM_WIDTH
    const span = SIDE + 2 * r
    const size = Math.round((span + 2 * SHADOW_ROOM) * pixels)
    const shift = { x: 0.22, y: 0.3 }
    return rasterOf(size, size, 0, 0, (i, j) => {
        const x = -SHADOW_ROOM + (i + 0.5) / pixels - shift.x
        const y = -SHADOW_ROOM + (j + 0.5) / pixels - shift.y
        const dx = Math.max(0 - x, x - span, 0)
        const dy = Math.max(0 - y, y - span, 0)
        const outside = Math.hypot(dx, dy)
        const cover = 0.55 * (1 - smoothstep(0, 0.9, outside))
        return [linear('#120d06'), cover]
    })
}
