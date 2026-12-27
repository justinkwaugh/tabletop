// The board's pictures, lit by the same sun as the pieces: the floor of a jungle temple, its
// flagstones in two stones like a chequer, moss in the joints, inside a low wall of big blocks
// with vines over it; the face of its plinth; and its shadow on the table. Each is drawn as the
// screen sees it, so one picture serves every way the board is turned but for the chequer, which
// a quarter turn swaps.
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
import { BOARD_DEPTH, RIM_WIDTH, WALL_HEIGHT, WALL_TOP } from '../view.js'

// Warm limestone and blue-grey slate: the pale stone warm against the white amazons' cool marble,
// the slate light enough to set off the black ones' jet.
export const STONE = {
    pale: linear('#c9b48e'),
    paleDeep: linear('#ab976f'),
    dark: linear('#5c6c74'),
    darkDeep: linear('#45535a'),
    rim: linear('#998a70'),
    rimDeep: linear('#776a54'),
    moss: linear('#55862e'),
    mossDeep: linear('#30521b'),
    dirt: linear('#3a3126'),
    lichen: linear('#c3c286')
}
const WHITE: Rgb = [1, 1, 1]

export const swell = fractal2(noise2(3), 5)
export const grain = fractal2(noise2(17), 4)
export const mossy = fractal2(noise2(23), 4)
export const wobble = fractal2(noise2(41), 3)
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
    vine?: Vine
}

// A vine over the wall where a point lies: on a leaf, with its own shade of green, or on the stem.
type Vine = { leaf: boolean; tone: number; edge: number }
const LEAF = { light: linear('#6f9a3c'), dark: linear('#2f5a1c'), stem: linear('#3e4a24') }
const VINE_GAP = 0.34
const LEAF_STEP = 0.05

// Where a vine on the wall is, `depth` squares along it from its root, `along` the wall: each
// slot a vine's width apart grows one or none, as the wall's `vines` say, and half as many on the
// left and near walls, so their letters stay clear. Each ends with its tip on the stone. On the
// near wall they climb from the earth up its front and over its top towards the squares; the far
// and side walls' come over from outside, and the far wall's hang down its inside.
function vineAt(side: number, along: number, depth: number): Vine | undefined {
    const slot = Math.floor(along / VINE_GAP)
    const density = WALL.vines * (side === 0 || side === 3 ? 0.5 : 1)
    const r = RIM_WIDTH
    const reach: [number, number] =
        side === 3
            ? [BOARD_DEPTH + WALL_HEIGHT + 0.24, BOARD_DEPTH + WALL_HEIGHT + r - 0.06]
            : side === 2
              ? [0.25, r + WALL_HEIGHT - 0.04]
              : [0.2, r - 0.06]
    let found: Vine | undefined
    for (let c = slot - 1; c <= slot + 1; c++) {
        const seed = 3000 + WALL.vineSeed * 7919 + side * 977 + c * 13
        if (random(seed, 0) > density) continue
        const length = reach[0] + random(seed, 1) * (reach[1] - reach[0])
        if (depth < 0 || depth > length + 0.04) continue
        const amp = 0.015 + random(seed, 3) * 0.03
        const wave = 7 + random(seed, 4) * 8
        const start = (c + 0.2 + random(seed, 2) * 0.6) * VINE_GAP
        const centre = (d: number) =>
            start +
            amp * Math.sin(d * wave + random(seed, 5) * 6.3) +
            (wobble(d * 3, seed) - 0.5) * 0.06
        const off = along - centre(depth)
        const thin = 1 - (0.5 * depth) / length
        if (depth <= length && Math.abs(off) < 0.011 * thin) {
            found = found ?? { leaf: false, tone: 0, edge: 0 }
        }
        // Leaves in turn either side of the stem, smaller towards its end.
        const near = Math.round(depth / LEAF_STEP)
        for (let k = near - 1; k <= near + 1; k++) {
            const at = k * LEAF_STEP
            if (k < 1 || at > length) continue
            const turn = k % 2 === 0 ? 1 : -1
            const size = 0.05 * (0.7 + random(seed, 10 + k) * 0.6) * (1 - (0.4 * at) / length)
            const dx = along - (centre(at) + turn * size * 0.85)
            const dy = depth - at - size * 0.3
            const angle = turn * 0.7
            const u = (dx * Math.cos(angle) + dy * Math.sin(angle)) / size
            const v = (-dx * Math.sin(angle) + dy * Math.cos(angle)) / (size * 0.55)
            const edge = u * u + v * v
            if (edge < 1 && (found === undefined || !found.leaf || edge < found.edge)) {
                found = { leaf: true, tone: random(seed, 30 + k), edge }
            }
        }
    }
    return found
}

function vineColor(color: Rgb, vine: Vine | undefined): Rgb {
    if (vine === undefined) return color
    if (!vine.leaf) return LEAF.stem
    // A leaf is paler towards its middle, where it bows up.
    return scale(mix(LEAF.dark, LEAF.light, vine.tone), 0.75 + 0.35 * (1 - vine.edge))
}

export const JOINT = 0.026
const BEVEL = 0.08
const DEPTH = 0.035

// A worn stone's surface: a bevel up from the joint, a gentle swell and tilt of its own, grain
// and shallow pits.
function stoneHeight(
    x: number,
    y: number,
    inside: number,
    seed: number,
    bevelWidth = BEVEL,
    // Where in its stone the point is, for the stone's tilt.
    u = x % 1,
    v = y % 1
): number {
    const joint = JOINT + (wobble(x * 3, y * 3) - 0.5) * 0.018
    if (inside < joint) return 0
    const bevel = smoothstep(joint, joint + bevelWidth, inside)
    const tiltX = (random(seed, 1) - 0.5) * 0.012
    const tiltY = (random(seed, 2) - 0.5) * 0.012
    const pit = pits(x * 7 + seed, y * 7)
    const dent = (1 - smoothstep(0.0, 0.18, pit.near)) * 0.006
    return (
        DEPTH * bevel +
        tiltX * u +
        tiltY * v +
        (swell(x * 1.4 + seed, y * 1.4) - 0.5) * 0.012 * bevel +
        (grain(x * 18, y * 18) - 0.5) * 0.003 -
        dent * bevel
    )
}

// Where the stones laid along a run `length` long break, from 0: each `mean` long, give or take
// two fifths, none much shorter than half that.
const breaksMade = new Map<string, number[]>()
function breaksOf(seed: number, length: number, mean: number): number[] {
    const key = `${seed} ${length} ${mean}`
    const made = breaksMade.get(key)
    if (made) return made
    const breaks = [0]
    for (let k = 0; breaks[breaks.length - 1] < length; k++) {
        breaks.push(breaks[breaks.length - 1] + mean * (0.6 + random(seed, k) * 0.8))
    }
    if (length - breaks[breaks.length - 2] < mean * 0.5) breaks.splice(breaks.length - 2, 1)
    breaks[breaks.length - 1] = length
    breaksMade.set(key, breaks)
    return breaks
}

// The stone of a run of breaks that `along` falls in: its index, start and end.
function stoneOf(breaks: number[], along: number): { k: number; start: number; end: number } {
    let k = 0
    while (k < breaks.length - 2 && along >= breaks[k + 1]) k++
    return { k, start: breaks[k], end: breaks[k + 1] }
}

// The wall round the squares, beyond its width and height (view.ts): how far its inner face
// leans back as it rises, about how long its capstones run along a side, how much darker its stone
// is, the height of the courses its faces are laid in and about how long their blocks run, how
// thick vines grow over it and which of the ways they could grow.
const WALL = {
    lean: 0.015,
    block: 2.4,
    tone: 0.25,
    course: 0.3,
    length: 0.7,
    vines: 0.65,
    vineSeed: 4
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
    // The wall: capstones along each side, and a block at each corner.
    const out = Math.max(-x, x - n, -y, y - n)
    const corner = (x < 0 || x >= n) && (y < 0 || y >= n)
    let inside: number
    let seed: number
    let local: { u: number; v: number } | undefined
    let vine: Vine | undefined
    if (corner) {
        const cx = x < 0 ? x + r : x - n
        const cy = y < 0 ? y + r : y - n
        inside = Math.min(cx, r - cx, cy, r - cy)
        seed = 900 + (x < 0 ? 1 : 2) * 7 + (y < 0 ? 1 : 2)
    } else {
        const side = x < 0 ? 0 : x >= n ? 1 : y < 0 ? 2 : 3
        const along = x < 0 || x >= n ? y : x
        const across = x < 0 ? x + r : x >= n ? x - n : y < 0 ? y + r : y - n
        // The capstones run their own lengths, so their joints do not line up with the squares'.
        const stone = stoneOf(breaksOf(side * 13 + 1, n, WALL.block), along)
        inside = Math.min(along - stone.start, stone.end - along, across, r - across)
        seed = 500 + stone.k * 11 + side * 101
        local = { u: along - (stone.start + stone.end) / 2, v: across - r / 2 }
        vine = vineAt(side, along, side === 3 ? BOARD_DEPTH + WALL_HEIGHT + r - out : r - out)
    }
    // The wall's top is cut square, so the letters have room on it.
    let height = stoneHeight(x, y, inside, seed, 0.035, local?.u, local?.v)
    // The corner blocks stand a little proud of the runs between them.
    if (corner) height += 0.03 * smoothstep(JOINT, JOINT + 0.02, inside)
    // The wall rises from the joint at its foot, and its outer edge rounds down to the plinth.
    height += WALL_HEIGHT * smoothstep(JOINT * 0.5, JOINT + WALL.lean, Math.min(out, r - out))
    height -= 0.05 * smoothstep(r - 0.05, r, out) ** 2
    // A carved ring on each corner block.
    if (corner) {
        const cx = (x < 0 ? x + r : x - n) - r / 2
        const cy = (y < 0 ? y + r : y - n) - r / 2
        const ring = 1 - Math.abs(Math.hypot(cx, cy) - 0.14) / 0.018
        const dot = 1 - Math.hypot(cx, cy) / 0.045
        if (ring > 0) height -= 0.012 * ring
        if (dot > 0) height -= 0.012 * dot
    }
    // Leaves stand a little off the stone.
    if (vine?.leaf) height += 0.02 * Math.sqrt(1 - vine.edge)
    return { seed, dark: false, border: true, inside, height, vine }
}

function stoneColor(x: number, y: number, spot: Spot): Rgb {
    const joint = JOINT + (wobble(x * 3, y * 3) - 0.5) * 0.018
    const base = spot.border
        ? scale(mix(STONE.rim, STONE.rimDeep, swell(x * 2 + 40, y * 2)), 1 - WALL.tone)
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
    return vineColor(color, spot.vine)
}

function lit(color: Rgb, nx: number, ny: number, occluded: number): Rgb {
    const length = Math.hypot(nx, ny, 1)
    const facing = (nx * SUN.x + ny * SUN.y + SUN.z) / length
    const s = facing / SUN.z - 1 - occluded
    return s >= 0
        ? mix(color, WHITE, Math.min(0.5, s * 0.6))
        : mix(color, scale(color, 0.32), Math.min(1, -s * 1.1))
}

// The board's top, the wall included, as a view at `tilt` sees it (1 straight down): x right
// and y towards you, from the wall's far left corner, `pixels` to a square. The wall's top reaches
// above the far edge, so the picture starts WALL_TOP higher, as the view sees it. `parity` 1 swaps
// the chequer, for the board turned a quarter.
export function drawBoardTop(parity: number, pixels: number, tilt = 1): Raster {
    return drawTopLayer(parity, pixels, tilt, 'top')
}

// The wall's shadow over the squares, as a shade over the same picture: the board's top leaves it
// out, so it can lie over the craters too.
export function drawWallShade(pixels: number, tilt = 1): Raster {
    return drawTopLayer(0, pixels, tilt, 'shade')
}

// Only the near wall, over the same picture, for the board to draw in front of the pieces on the
// nearest row, which it hides the feet of.
export function drawNearWall(pixels: number, tilt: number): Raster {
    return drawTopLayer(0, pixels, tilt, 'wall')
}

function drawTopLayer(
    parity: number,
    pixels: number,
    tilt: number,
    layer: 'top' | 'shade' | 'wall'
): Raster {
    const r = RIM_WIDTH
    const n = SIDE
    const span = n + 2 * r
    const rise = Math.sqrt(1 - tilt * tilt)
    const top = WALL_TOP
    const above = rise * top
    const e = 0.5 / pixels
    const heightAt = (x: number, y: number) => spotAt(x, y, parity).height
    const onSquares = (x: number, y: number) => x >= 0 && x < n && y >= 0 && y < n
    // Where a view ray down through screen point (sx, sy) first meets the top: squares never
    // stand higher than a stone's swell, so a ray over them only starts looking there.
    type Hit = { x: number; y: number; z: number; face?: boolean }
    const hitOf = (sx: number, sy: number): Hit | undefined => {
        if (rise === 0) return { x: sx, y: sy, z: 0 }
        const dz = 0.004
        // A ray in front of the near edge comes over it this high: under the wall's top there, it
        // meets the wall's outer face; under the board's top, it misses.
        const entry = ((n + r) * tilt - sy) / rise
        if (entry < 0) return undefined
        const foot = JOINT + WALL.lean + 0.01
        if (entry < top && entry <= heightAt(sx, n + r - foot)) {
            return { x: sx, y: n + r - e, z: entry, face: true }
        }
        let previous: { y: number; z: number; above: number } | undefined
        for (let z = Math.min(top, entry); z >= -0.06; z -= dz) {
            const y = (sy + z * rise) / tilt
            if (z > DEPTH + 0.012 && onSquares(sx, y)) {
                previous = { y, z, above: z }
                continue
            }
            const over = z - heightAt(sx, y)
            if (over <= 0) {
                // Between the last step above the ground and this one below it.
                if (previous === undefined) return { x: sx, y, z }
                const t = previous.above / (previous.above - over)
                return { x: sx, y: previous.y + (y - previous.y) * t, z: previous.z - dz * t }
            }
            previous = { y, z, above: over }
        }
        return undefined
    }
    // How much of the sun reaches a point of the squares past the wall.
    const sunlit = (x: number, y: number, z: number) => {
        let light = 1
        for (let t = 0.004; z + SUN.z * t < top; t += 0.004) {
            const qx = x + SUN.x * t
            const qy = y + SUN.y * t
            if (onSquares(qx, qy)) continue
            const above = heightAt(qx, qy) - (z + SUN.z * t)
            if (above > 0) return 0
            light = Math.min(light, clamp((-above / t) * 12))
        }
        return light
    }
    const width = Math.round(span * pixels)
    const height = Math.round((span * tilt + above) * pixels)
    // Rays above this meet nothing nearer than the squares.
    const nearWallFrom = n * tilt - top * rise
    return rasterOf(width, height, 0, 0, (i, j) => {
        const sx = -r + (i + 0.5) / pixels
        const sy = -r * tilt - above + (j + 0.5) / pixels
        if (layer === 'wall' && sy < nearWallFrom) return [[0, 0, 0], 0]
        const hit = hitOf(sx, sy)
        if (hit === undefined) return [[0, 0, 0], 0]
        const { x, y, z } = hit
        if (x < -r || x > n + r || y < -r || y > n + r) return [[0, 0, 0], 0]
        if (layer === 'shade') {
            if (!onSquares(x, y)) return [[0, 0, 0], 0]
            return [[0, 0, 0], (1 - sunlit(x, y, heightAt(x, y) + 0.002)) * 0.66]
        }
        if (layer === 'wall' && !hit.face && y <= n) return [[0, 0, 0], 0]
        const spot = spotAt(x, y, parity)
        const dx = (heightAt(x + e, y) - heightAt(x - e, y)) / (2 * e)
        const dy = (heightAt(x, y + e) - heightAt(x, y - e)) / (2 * e)
        // A wall's face towards you, the far one's inside or the near one's outside: coursed
        // like the plinth below it, and in the shade like it.
        const out = Math.max(-x, x - n, -y, y - n)
        const rising = JOINT + WALL.lean + 0.006
        const farInside = y < 0 && x >= 0 && x < n && out < rising
        const nearOutside = y > n && out > r - rising
        if (spot.border && (hit.face || farInside || nearOutside)) {
            return [wallFace(x, z, farInside), 1]
        }
        const local = spot.border ? spot.height - WALL_HEIGHT : spot.height
        const occluded = clamp((DEPTH - local) / DEPTH) * 0.35
        return [lit(stoneColor(x, y, spot), -dx, -dy, occluded), 1]
    })
}

// A wall's face towards you at `x` along and `z` up from the squares' level, laid from the
// table: the near one's runs down over the plinth to the earth; the far one's inside stands on
// the squares' joint (`foot`).
function wallFace(x: number, z: number, foot: boolean): Rgb {
    const vine = foot ? vineAt(2, x, RIM_WIDTH + WALL_HEIGHT - z) : vineAt(3, x, BOARD_DEPTH + z)
    // Leaves stand off the face, catching more of the sky than the stone behind them.
    if (vine) return scale(vineColor([0, 0, 0], vine), vine.leaf ? 0.7 : 0.5)
    const mortar = 0.007 + wobble(x * 6, z * 6) * 0.004
    // How far up to the block's top edge, down to its bottom one and sideways to its end.
    const course = Math.floor((z + BOARD_DEPTH) / WALL.course)
    const span = SIDE + 2 * RIM_WIDTH
    const stone = stoneOf(breaksOf(40 + course * 7, span, WALL.length), x + RIM_WIDTH)
    const over = Math.min((course + 1) * WALL.course - BOARD_DEPTH, WALL_HEIGHT) - z
    const under = z - (course * WALL.course - BOARD_DEPTH)
    const sideways = Math.min(x + RIM_WIDTH - stone.start, stone.end - x - RIM_WIDTH)
    const seed = 700 + stone.k * 7 + course * 50
    let color = scale(mix(STONE.rim, STONE.rimDeep, swell(x * 2, z * 4 + seed)), 1 - WALL.tone)
    color = scale(color, 0.86 + grain(x * 30, z * 30) * 0.24 + (random(seed, 4) - 0.5) * 0.18)
    // Each block's edges are worn round: the top ones catch the sky, the bottom ones and the
    // mortar between them sit back in the shade.
    const joint = Math.min(sideways, over, under) < mortar
    let light = 0.55
    if (joint) {
        color = mix(STONE.dirt, STONE.mossDeep, mossy(x * 9, z * 9))
        light -= 0.14
    } else {
        light += 0.12 * (1 - smoothstep(mortar, mortar + 0.02, over))
        light -= 0.16 * (1 - smoothstep(mortar, mortar + 0.025, under))
        light -= 0.08 * (1 - smoothstep(mortar, mortar + 0.02, sideways))
    }
    // Moss hangs in tongues from the top, grows up from a joint at the foot, and earth is
    // splashed up the plinth.
    const hang = 0.015 + mossy(x * 4, 7) * 0.05
    color = mix(color, STONE.moss, (1 - smoothstep(hang * 0.6, hang, WALL_HEIGHT - z)) * 0.7)
    if (foot) {
        const growth = 1 - smoothstep(0, 0.02 + mossy(x * 5, 3) * 0.03, z)
        color = mix(color, STONE.mossDeep, growth * 0.8)
    }
    color = mix(color, STONE.dirt, smoothstep(-BOARD_DEPTH * 0.3, -BOARD_DEPTH, z) * 0.55)
    return scale(color, light)
}

// The plinth's near face below the wall's, as the tilted view sees it: the wall's courses run
// on down it to the earth.
export function drawBoardFace(rise: number, pixels: number): Raster {
    const span = SIDE + 2 * RIM_WIDTH
    const width = Math.round(span * pixels)
    const height = Math.max(1, Math.round(BOARD_DEPTH * rise * pixels))
    return rasterOf(width, height, 0, 0, (i, j) => {
        const x = (i + 0.5) / pixels
        const down = (j + 0.5) / pixels / rise
        return [wallFace(x - RIM_WIDTH, -down, false), 1]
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

// A flagstone an arrow has struck, square to the screen and anchored at its centre: broken into
// shards round a crater where the point went in, the shards sunk towards it and tipped, the
// cracks between them open to the dirt, and the whole stone darkened and stained with the
// arrow's dust, so a blocked square reads as one at a glance however its arrow leans. The joints
// round it are left clear for the board's own moss to show. `dark` picks the flagstone's stone.
export const RUBBLE_REACH = 0.5

// How a struck flagstone is drawn, for weighing how loud it should be against its arrow.
export type RubbleStyle = {
    // The arrow's dust over the stone, 1 as thick as it goes.
    stain: number
    // A wash over the whole stone, whatever the arrow: soot, or stone ground to powder.
    wash?: { color: Rgb; amount: number }
    // How bright the broken stone stays.
    bright: number
    // How wide the cracks open, and how many run out from the point.
    crack: number
    rays: [number, number]
    // A second break across most shards, fine crazing on the outer ones, chips thrown up.
    rings: boolean
    crazing: boolean
    chips: boolean
    // How far each shard tips its own way.
    tip: number
    // The stone sunk below its neighbours: shade inside its edge.
    sunk: number
}

export const RUBBLE_STYLE: RubbleStyle = {
    stain: 1,
    bright: 1,
    crack: 1,
    rays: [7, 9],
    rings: true,
    crazing: true,
    chips: true,
    tip: 0.16,
    sunk: 0
}

export function drawRubble(
    dark: boolean,
    seed: number,
    dust: Rgb,
    pixels: number,
    style: RubbleStyle = RUBBLE_STYLE
): Raster {
    const size = Math.round(2 * RUBBLE_REACH * pixels)
    const centre = {
        x: (random(seed, 11) - 0.5) * 0.1,
        y: (random(seed, 12) - 0.5) * 0.1
    }
    const rays = style.rays[0] + Math.floor(random(seed, 13) * (style.rays[1] - style.rays[0] + 1))
    const turn = random(seed, 14) * Math.PI * 2
    const rayAngles = Array.from(
        { length: rays },
        (_, k) => turn + ((k + 0.5 + (random(seed, 20 + k) - 0.5) * 0.6) * Math.PI * 2) / rays
    )
    const crater = 0.15 + random(seed, 15) * 0.03
    const ring = 0.3 + random(seed, 16) * 0.06
    const chips = cellular(seed + 71)
    const craze = cellular(seed + 83)
    const bend = fractal2(noise2(seed + 97), 3)

    // Which shard a point lies on, how far it is from the nearest crack, and its height.
    const shardAt = (x: number, y: number) => {
        const dx = x - centre.x
        const dy = y - centre.y
        const r = Math.hypot(dx, dy)
        const angle = Math.atan2(dy, dx) + (bend(x * 3, y * 3) - 0.5) * 0.5
        // The shard's sector is the ray the point lies past, counting round.
        let sector = 0
        let past = Infinity
        let toRay = Infinity
        for (let k = 0; k < rays; k++) {
            const off = Math.atan2(Math.sin(angle - rayAngles[k]), Math.cos(angle - rayAngles[k]))
            toRay = Math.min(toRay, Math.abs(off) * r)
            const round = (off + Math.PI * 2) % (Math.PI * 2)
            if (round < past) {
                past = round
                sector = k
            }
        }
        // Most sectors break again across, each at its own distance.
        const ringAt =
            ring + (random(seed, 120 + sector) - 0.5) * 0.12 + (bend(angle * 2 + 9, 3) - 0.5) * 0.1
        const broken = style.rings && random(seed, 140 + sector) < 0.75
        const outer = broken && r > ringAt
        const toRing = broken ? Math.abs(r - ringAt) : Infinity
        const id = sector * 2 + (outer ? 1 : 0)
        // Cracks open widest by the crater and close as they run out.
        const width = (0.01 + 0.022 * (1 - smoothstep(crater, 0.6, r))) * style.crack
        const fine = craze(x * 9 + seed, y * 9)
        const crack = Math.min(toRay, toRing) - width
        const crazing = outer && style.crazing ? fine.edge - 0.035 : 1
        let height: number
        if (r < crater) {
            height = -0.05 * (1 - (r / crater) ** 2) - 0.02
        } else {
            // Each shard sinks towards the crater and tips its own way.
            const sink = -0.028 * (1 - smoothstep(crater, 0.7, r))
            const tipX = (random(seed, 40 + id) - 0.5) * style.tip
            const tipY = (random(seed, 60 + id) - 0.5) * style.tip
            height = sink + tipX * dx + tipY * dy + (random(seed, 80 + id) - 0.5) * 0.01
            if (crack < 0) height = -0.035
            else if (crazing < 0) height -= 0.004
            // Chips of stone thrown up round the crater.
            const chip = chips(x * 16, y * 16)
            if (style.chips && chip.id > 0.8 && chip.near < 0.2 && r < 0.42) {
                height = Math.max(height, 0.012 * (1 - chip.near / 0.2))
            }
        }
        return { r, id, crack, crazing, height }
    }

    const e = 0.5 / pixels
    const base = dark ? [STONE.dark, STONE.darkDeep] : [STONE.pale, STONE.paleDeep]
    const pit = mix(STONE.dirt, [0.01, 0.008, 0.006], 0.5)
    return rasterOf(size, size, size / 2, size / 2, (i, j) => {
        const x = -RUBBLE_REACH + (i + 0.5) / pixels
        const y = -RUBBLE_REACH + (j + 0.5) / pixels
        const inside = RUBBLE_REACH - Math.max(Math.abs(x), Math.abs(y))
        const joint = JOINT + (wobble(x * 3 + seed, y * 3) - 0.5) * 0.018
        // The joint: left to the board, but for the arrow's dust settled in it.
        if (inside < joint) {
            const near = 1 - smoothstep(0.25, 0.6, Math.hypot(x - centre.x, y - centre.y))
            return [mix(STONE.dirt, dust, 0.4), near * 0.45 * style.stain]
        }
        const here = shardAt(x, y)
        const nx = -(shardAt(x + e, y).height - shardAt(x - e, y).height) / (2 * e)
        const ny = -(shardAt(x, y + e).height - shardAt(x, y - e).height) / (2 * e)
        let color = mix(base[0], base[1], swell(x * 1.3 + seed, y * 1.3) * 0.7)
        color = scale(
            color,
            (0.9 + grain(x * 30, y * 30) * 0.2) *
                (0.5 + random(seed, 100 + here.id) * 0.14) *
                style.bright
        )
        if (style.wash) color = mix(color, style.wash.color, style.wash.amount)
        // The arrow's dust over all the stone, thickest round the crater, in streaks along the
        // cracks.
        const streak = 1 - smoothstep(0, 0.04, here.crack)
        const stain = clamp(
            0.38 +
                0.45 * (1 - smoothstep(crater, 0.55, here.r)) +
                0.2 * streak +
                0.2 * (mossy(x * 11 + seed, y * 11) - 0.45)
        )
        color = mix(color, dust, stain * style.stain)
        if (here.r < crater) {
            color = mix(pit, dust, (0.25 + 0.35 * (here.r / crater) ** 2) * style.stain)
        } else if (here.crack < 0) color = pit
        else if (here.crazing < 0) color = scale(color, 0.7)
        const occluded =
            (here.crack < 0 || here.r < crater ? 0.25 : 0) +
            style.sunk * (1 - smoothstep(joint, joint + 0.12, inside))
        // The stone round the edge fades into the board's own, so the square keeps its outline.
        const edge = smoothstep(joint, joint + 0.02, inside)
        return [lit(color, nx, ny, occluded), edge]
    })
}
