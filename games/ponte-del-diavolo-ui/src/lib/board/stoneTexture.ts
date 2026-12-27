// Istrian stone and herringbone brick for the tiles' tops, shaded pixel by pixel in plan units:
// soft mottling and grain, weathering as a height field lit by the board's light, and grime
// settled in its hollows. A trial for the tile-options page; the chosen look gets rendered ahead
// of time by a script.
import { seeded } from './tileLooks.js'

export type Rgb = [number, number, number]
type Light = { x: number; y: number; z: number }

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
export const smoothstep = (from: number, to: number, value: number) => {
    const t = clamp((value - from) / (to - from))
    return t * t * (3 - 2 * t)
}

export function linear(color: string): Rgb {
    const value = parseInt(color.slice(1), 16)
    const channel = (shift: number) => {
        const c = ((value >> shift) & 255) / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }
    return [channel(16), channel(8), channel(0)]
}

export function srgb(channel: number): number {
    const value = clamp(channel)
    return value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055
}

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
]

export function noise2(seed: number): (x: number, y: number) => number {
    const next = seeded(seed)
    const size = 256
    const values = Array.from({ length: size * size }, () => next())
    const at = (x: number, y: number) => values[(y & (size - 1)) * size + (x & (size - 1))]
    const fade = (t: number) => t * t * (3 - 2 * t)
    return (x, y) => {
        const x0 = Math.floor(x)
        const y0 = Math.floor(y)
        const fx = fade(x - x0)
        const fy = fade(y - y0)
        const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx
        const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx
        return top + (bottom - top) * fy
    }
}

export function fractal(noise: (x: number, y: number) => number, octaves: number) {
    return (x: number, y: number) => {
        let total = 0
        let weight = 1
        let frequency = 1
        let sum = 0
        for (let octave = 0; octave < octaves; octave++) {
            total += noise(x * frequency + octave * 17.3, y * frequency - octave * 9.1) * weight
            sum += weight
            weight /= 2
            frequency *= 2
        }
        return total / sum
    }
}

export const roughness = fractal(noise2(23), 3)
const pitField = noise2(37)
const finePits = noise2(39)
export const erosion = fractal(noise2(31), 3)
export const chips = fractal(noise2(41), 2)
export const tint = fractal(noise2(11), 2)

// How much relief a surface carries, each part 0 for none and 1 for the usual amount.
export type Relief = { rough: number; pits: number; erosion: number; wear: number }

// A surface over the unit square, its height in square widths and how much its hollows are
// shut in from the light, 0 to 1.
type Surface = {
    height: (u: number, v: number) => number
    color: (u: number, v: number) => Rgb
    occlusion: (u: number, v: number) => number
}

const WHITE: Rgb = [1, 1, 1]

// Shades a surface lit by `light`: faces turned to it lighter, faces turned away darker,
// hollows darker still.
function shadeSurface(surface: Surface, size: number, light: Light): Uint8ClampedArray {
    const data = new Uint8ClampedArray(size * size * 4)
    const step = 1 / size
    for (let j = 0; j < size; j++) {
        for (let i = 0; i < size; i++) {
            const u = (i + 0.5) * step
            const v = (j + 0.5) * step
            const hx = (surface.height(u + step, v) - surface.height(u - step, v)) / (2 * step)
            const hy = (surface.height(u, v + step) - surface.height(u, v - step)) / (2 * step)
            const length = Math.hypot(hx, hy, 1)
            const diffuse = (-hx * light.x - hy * light.y + light.z) / length / light.z
            const shade = diffuse - 1 - surface.occlusion(u, v) * 0.12
            const base = surface.color(u, v)
            const shadow: Rgb = [base[0] * 0.35, base[1] * 0.33, base[2] * 0.32]
            const color =
                shade >= 0
                    ? mix(base, WHITE, Math.min(0.6, shade * 0.55))
                    : mix(base, shadow, Math.min(1, -shade * 0.9))
            const at = (j * size + i) * 4
            data[at] = srgb(color[0]) * 255
            data[at + 1] = srgb(color[1]) * 255
            data[at + 2] = srgb(color[2]) * 255
            data[at + 3] = 255
        }
    }
    return data
}

const STONE = {
    light: linear('#f1eee6'),
    dark: linear('#d8d3c7'),
    warm: linear('#ece4d2')
}

// How far in from the top's visible edge, given the square's `edge` inset.
// A tile's outline in plan: `gap` in from the square's sides, its corners rounded to `corner`,
// and its top rolling over into its sides through a quarter round `round` across.
export type TileForm = { gap: number; corner: number; round: number }

// How far inside the tile's outline a point lies, negative outside it.
export function insideOutline(u: number, v: number, form: TileForm): number {
    const half = 0.5 - form.gap - form.corner
    const qx = Math.abs(u - 0.5) - half
    const qy = Math.abs(v - 0.5) - half
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0)
    return form.corner - outside
}

// How far the top has dropped `inside` the outline, rounding over a quarter circle `round`
// across.
function rollOver(inside: number, round: number): number {
    if (inside >= round) return 0
    const t = Math.min(1, (round - Math.max(0, inside)) / round)
    return round * (1 - Math.sqrt(Math.max(0, 1 - t * t)))
}

// Pits: a scatter of larger ones and many fine, each a bowl deepest in its middle. The noise is
// read on turned axes, so the pits do not line up with the square's sides.
const TURN = { cos: Math.cos(0.55), sin: Math.sin(0.55) }
export function turned(noise: (x: number, y: number) => number, x: number, y: number): number {
    return noise(x * TURN.cos - y * TURN.sin, x * TURN.sin + y * TURN.cos)
}

export function pitDepth(x: number, y: number, amount: number): number {
    if (amount === 0) return 0
    const large = clamp((turned(pitField, x * 15, y * 15) - 0.66) / 0.24) ** 1.3 * 0.007
    const fine = clamp((turned(finePits, x * 38, y * 38) - 0.7) / 0.22) ** 1.3 * 0.003
    return (large + fine) * amount
}

// Istrian stone in relief: a granular surface, pits, broad shallow hollows worn by the weather,
// and its edges worn round and chipped.
export function renderStone(
    seed: number,
    size: number,
    light: Light,
    form: TileForm,
    relief: Relief
): Uint8ClampedArray {
    const random = seeded(seed * 7919 + 17)
    const tone = random()
    const warmth = random()
    const ox = random() * 200
    const oy = random() * 200
    const base = mix(mix(STONE.light, STONE.dark, 0.1 + tone * 0.25), STONE.warm, warmth * 0.35)
    const pits = (u: number, v: number) => pitDepth(u + ox, v + oy, relief.pits)
    // The rounded edge, worn unevenly and chipped.
    const wornEdge = (u: number, v: number) => {
        const round = form.round * (1 + relief.wear * 0.7 * (chips(u * 9 + ox, v * 9 + oy) - 0.4))
        return rollOver(insideOutline(u, v, form), round)
    }
    return shadeSurface(
        {
            height: (u, v) =>
                (turned(roughness, u * 20 + ox, v * 20 + oy) - 0.5) * 0.004 * relief.rough -
                pits(u, v) -
                smoothstep(0.45, 0.8, turned(erosion, u * 4.5 + ox, v * 4.5 + oy)) *
                    0.012 *
                    relief.erosion -
                wornEdge(u, v),
            color: (u, v) => {
                const t = (tint(u * 8 + ox, v * 8 + oy) - 0.5) * 0.06
                return mix(base, t > 0 ? WHITE : [0, 0, 0], Math.abs(t))
            },
            occlusion: (u, v) => Math.min(1, pits(u, v) / 0.006)
        },
        size,
        light
    )
}

// Herringbone brick at 45°, `BRICK` across: sized so the pattern repeats a third of a square
// along and a sixth up, so every square holds the same herringbone and it runs on from square
// to square.
export const BRICK = 1 / (6 * Math.SQRT2)
const BRICK_COLOURS = [
    '#b4513a',
    '#a6462f',
    '#c0614a',
    '#9c3f2c',
    '#b85a3f',
    '#aa4b36',
    '#c46a50'
].map(linear)
const MORTAR = linear('#cdbfa8')

type BrickHit = { id: number; inside: number; x: number; y: number }

// The brick under a point of the board's plan: its number and how far inside its edges the
// point lies, in brick widths.
function brickAt(px: number, py: number): BrickHit {
    const c = Math.SQRT1_2 * BRICK
    const a = (px / c + py / c) / 2
    const b = (py / c - px / c) / 2
    const fa = Math.floor(a)
    const fb = Math.floor(b)
    for (let ox = fa - 2; ox <= fa; ox++) {
        for (let oy = fb - 3; oy <= fb; oy++) {
            if ((((ox - oy) % 4) + 4) % 4 !== 0) continue
            // Lying along the course, then standing across it.
            if (a >= ox && a < ox + 2 && b >= oy && b < oy + 1) {
                const inside = Math.min(a - ox, ox + 2 - a, b - oy, oy + 1 - b)
                return { id: ox * 1009 + oy * 2, inside, x: a, y: b }
            }
            if (a >= ox && a < ox + 1 && b >= oy + 1 && b < oy + 3) {
                const inside = Math.min(a - ox, ox + 1 - a, b - oy - 1, oy + 3 - b)
                return { id: ox * 1009 + oy * 2 + 1, inside, x: a, y: b }
            }
        }
    }
    return { id: 0, inside: 0, x: a, y: b }
}

// Each brick's own colour, tilt and wear: `seed` sets a tile's look apart from the others'.
const BRICK_DRAWS = new Map<string, number[]>()
function brickDraws(id: number, seed: number): number[] {
    const key = `${id} ${seed}`
    let draws = BRICK_DRAWS.get(key)
    if (draws === undefined) {
        const next = seeded(id * 2654435761 + seed * 40503)
        draws = [next(), next(), next(), next(), next()]
        BRICK_DRAWS.set(key, draws)
    }
    return draws
}

// One square's brick in relief: bricks rounded and chipped at their edges, pitted and rough,
// the mortar sunk between them.
export function renderBrick(
    seed: number,
    size: number,
    light: Light,
    form: TileForm,
    relief: Relief
): Uint8ClampedArray {
    const joint = 0.065 * BRICK
    const round = (0.12 + 0.12 * relief.wear) * BRICK
    const offset = seeded(seed * 7919 + 29)
    const ox = offset() * 200
    const oy = offset() * 200
    const at = (u: number, v: number) => {
        const brick = brickAt(u, v)
        const hit = { id: brick.id, x: brick.x % 1, y: brick.y % 1 }
        const px = u + ox
        const py = v + oy
        const ragged = (chips(px * 26, py * 26) - 0.5) * 0.012 * relief.wear
        return { px, py, hit, inside: brick.inside * BRICK - joint + ragged }
    }
    return shadeSurface(
        {
            height: (u, v) => {
                const s = at(u, v)
                const rough = (roughness(s.px * 24, s.py * 24) - 0.5) * 0.004 * relief.rough
                if (s.inside < 0)
                    return -0.009 + rough * 0.5 - rollOver(insideOutline(u, v, form), form.round)
                const [, tiltX, tiltY, sink] = brickDraws(s.hit.id, seed)
                const lie =
                    ((tiltX - 0.5) * s.hit.x + (tiltY - 0.5) * s.hit.y) * 0.004 -
                    sink * 0.002 * relief.wear
                const drop = 1 - smoothstep(0, round, s.inside)
                const edge = rollOver(insideOutline(u, v, form), form.round)
                return (
                    lie -
                    drop * drop * 0.008 +
                    rough -
                    pitDepth(s.px, s.py, relief.pits) * 0.8 -
                    edge
                )
            },
            color: (u, v) => {
                const s = at(u, v)
                if (s.inside < 0) return MORTAR
                const [pick] = brickDraws(s.hit.id, seed)
                const color = BRICK_COLOURS[Math.floor(pick * BRICK_COLOURS.length)]
                const t = (tint(s.px * 14 + pick * 50, s.py * 14) - 0.5) * 0.12
                return mix(color, t > 0 ? WHITE : [0, 0, 0], Math.abs(t))
            },
            occlusion: (u, v) => {
                const s = at(u, v)
                if (s.inside < 0) return 0.6
                return Math.min(1, (pitDepth(s.px, s.py, relief.pits) * 0.8) / 0.005)
            }
        },
        size,
        light
    )
}

// A tile's side facing you, as seen straight on: `s` runs 0 to 1 along the side from your
// left, `z` up from the water. Round the rounded corners the side turns away, and is lit by the
// way it faces there.
export type SideFrame = {
    // The side's outward direction and its direction left to right, in plan.
    normal: { x: number; y: number }
    along: { x: number; y: number }
    // The heights the image spans, top row first.
    zTop: number
    zBottom: number
}

export function renderSide(
    kind: 'stone' | 'brick',
    seed: number,
    width: number,
    height: number,
    light: Light,
    form: TileForm,
    frame: SideFrame,
    relief: Relief,
    ambient: number
): Uint8ClampedArray {
    const random = seeded(seed * 7919 + 17)
    const tone = random()
    const warmth = random()
    const ox = random() * 200 + 300
    const oy = random() * 200
    const stoneBase = mix(
        mix(STONE.light, STONE.dark, 0.1 + tone * 0.25),
        STONE.warm,
        warmth * 0.35
    )
    const sideLength = 1 - 2 * form.gap
    const straight = 0.5 - form.gap - form.corner
    // Bricks on the side: the cut ends of the paving's bricks, which stand in one layer.
    const joint = 0.009
    const cx = 0.5
    const cy = 0.5
    const planAt = (s: number) => ({
        x: cx + frame.normal.x * (0.5 - form.gap) + frame.along.x * (s - 0.5) * sideLength,
        y: cy + frame.normal.y * (0.5 - form.gap) + frame.along.y * (s - 0.5) * sideLength
    })
    // The side's outward normal at `a` from its middle, turning round a corner.
    const normalAt = (a: number) => {
        const beyond = Math.abs(a) - straight
        const turn = beyond <= 0 ? 0 : Math.asin(Math.min(1, beyond / form.corner)) * Math.sign(a)
        const c = Math.cos(turn)
        const sn = Math.sin(turn)
        return {
            x: frame.normal.x * c + frame.along.x * sn,
            y: frame.normal.y * c + frame.along.y * sn,
            // The way along the surface there.
            tx: frame.along.x * c - frame.normal.x * sn,
            ty: frame.along.y * c - frame.normal.y * sn
        }
    }

    // One layer of bricks standing in the herringbone: the side shows their cut ends, full
    // height, parted where the top's joints meet the edge.
    const brickOf = (s: number) => {
        const p = planAt(s)
        const hit = brickAt(p.x, p.y)
        return { id: hit.id, inside: hit.inside * BRICK * Math.SQRT2 }
    }

    const relief3 = (s: number, z: number): number => {
        const rough = (turned(roughness, s * 20 + ox, z * 20 + oy) - 0.5) * 0.004 * relief.rough
        if (kind === 'stone') {
            return (
                rough -
                pitDepth(s + ox, z + oy, relief.pits) -
                smoothstep(0.45, 0.8, turned(erosion, s * 4.5 + ox, z * 4.5 + oy)) *
                    0.008 *
                    relief.erosion
            )
        }
        const brick = brickOf(s)
        if (brick.inside < joint / 2) return -0.006 + rough * 0.5
        const edgeRound = 0.012
        const drop = 1 - smoothstep(joint / 2, joint / 2 + edgeRound, brick.inside)
        return rough - drop * drop * 0.005 - pitDepth(s + ox, z + oy, relief.pits) * 0.8
    }

    const data = new Uint8ClampedArray(width * height * 4)
    const ds = 1 / width
    const dz = (frame.zTop - frame.zBottom) / height
    for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
            const s = (i + 0.5) * ds
            const z = frame.zTop - (j + 0.5) * dz
            const a = (s - 0.5) * sideLength
            const n = normalAt(a)
            // Along the side's surface, and up it.
            const hs = (relief3(s + ds, z) - relief3(s - ds, z)) / (2 * ds * sideLength)
            const hz = (relief3(s, z + dz) - relief3(s, z - dz)) / (2 * dz)
            const nx = n.x - hs * n.tx
            const ny = n.y - hs * n.ty
            const nz = -hz
            const lengthN = Math.hypot(nx, ny, nz)
            // As a share of the top's colour in sRGB, like the drawn sides, so in linear light
            // its power.
            const flatFacing = Math.max(0, n.x * light.x + n.y * light.y)
            // In shade the relief still shows by a soft light from the sky, and the light's
            // own change across it.
            const relief =
                ((nx * light.x + ny * light.y + nz * light.z) / lengthN -
                    (n.x * light.x + n.y * light.y)) *
                    0.45 +
                (nz / lengthN) * 0.35
            const lit = (ambient + (1 - ambient) * (flatFacing / light.z)) * (1 + relief)
            const k = lit <= 1 ? Math.max(0, lit) ** 2.2 : lit
            let base: Rgb
            if (kind === 'stone') {
                const t = (tint(s * 8 + ox, z * 8 + oy) - 0.5) * 0.06
                base = mix(stoneBase, t > 0 ? WHITE : [0, 0, 0], Math.abs(t))
            } else {
                const brick = brickOf(s)
                if (brick.inside < joint / 2) base = MORTAR
                else {
                    const [pick] = brickDraws(brick.id, seed)
                    const t = (tint(s * 14 + pick * 50, z * 14) - 0.5) * 0.12
                    const color = BRICK_COLOURS[Math.floor(pick * BRICK_COLOURS.length)]
                    base = mix(color, t > 0 ? WHITE : [0, 0, 0], Math.abs(t))
                }
            }
            const color: Rgb =
                k <= 1
                    ? [base[0] * k, base[1] * k, base[2] * k]
                    : mix(base, WHITE, Math.min(0.6, k - 1))
            const at = (j * width + i) * 4
            data[at] = srgb(color[0]) * 255
            data[at + 1] = srgb(color[1]) * 255
            data[at + 2] = srgb(color[2]) * 255
            data[at + 3] = 255
        }
    }
    return data
}
