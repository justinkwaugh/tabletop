// The table: a floor of the Red Keep's pale red stone, dimmed as if by torchlight so that either
// board stands out as the brightest thing on it. Big dressed flags lie in courses of uneven
// height, each slab its own shade with faint bedding lines across it, their chamfered edges
// catching the light from the upper left and set in dark grout. The picture repeats edge to edge
// across the page, so every noise in it repeats over the tile.
// Only the /looks page runs this.
import { clamp, linear, mix, random, rasterOf, type Raster, type Rgb } from './noise.js'

const COLOR = {
    stone: linear('#5c3229'),
    deep: linear('#3e211c'),
    pale: linear('#7a4838'),
    grout: linear('#1e120f')
}

// Where each course of flags ends, down the tile.
const COURSES = [0, 0.3, 0.52, 0.8, 1]
// The grout's width and the chamfer's beyond it, as parts of the tile.
const GROUT = 2.5 / 1024
const CHAMFER = 10 / 1024

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
const wrap = (a: number, n: number) => ((a % n) + n) % n

// Value noise over a lattice of `across` by `down` cells that repeats across the tile.
function tiledNoise(seed: number, across: number, down: number) {
    return (x: number, y: number) => {
        const u = x * across
        const v = y * down
        const i = Math.floor(u)
        const j = Math.floor(v)
        const s = fade(u - i)
        const t = fade(v - j)
        const at = (di: number, dj: number) =>
            random(seed, wrap(i + di, across), wrap(j + dj, down))
        const a = at(0, 0)
        const b = at(1, 0)
        const c = at(0, 1)
        const d = at(1, 1)
        return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t
    }
}

// Octaves of tiled noise, each twice as fine and half as strong, in [0, 1).
function tiledFractal(seed: number, across: number, down: number, octaves: number) {
    const layers = Array.from({ length: octaves }, (_, octave) =>
        tiledNoise(seed + octave * 31, across << octave, down << octave)
    )
    return (x: number, y: number) => {
        let sum = 0
        let weight = 0.5
        let total = 0
        for (const layer of layers) {
            sum += layer(x, y) * weight
            total += weight
            weight *= 0.5
        }
        return sum / total
    }
}

const mottle = tiledFractal(41, 4, 4, 5)
const pits = tiledFractal(42, 96, 96, 2)
const grain = tiledFractal(43, 256, 256, 1)
const bedding = tiledFractal(44, 2, 2, 3)

// Each course's joints across the tile, two or three of them, unevenly spaced.
const courses = COURSES.slice(0, -1).map((top, row) => {
    const count = 2 + Math.floor(random(45, row) * 2)
    const start = random(46, row)
    const joints = Array.from({ length: count }, (_, k) =>
        wrap(start + k / count + (random(47, row, k) - 0.5) * 0.15, 1)
    ).toSorted((a, b) => a - b)
    return { top, bottom: COURSES[row + 1], joints }
})

function shade(t: number): Rgb {
    return t < 0.5
        ? mix(COLOR.deep, COLOR.stone, clamp(t * 2))
        : mix(COLOR.stone, COLOR.pale, clamp((t - 0.5) * 2))
}

function stoneAt(x: number, y: number): Rgb {
    const row = Math.max(
        0,
        courses.findIndex((course) => y < course.bottom)
    )
    const { top, bottom, joints } = courses[row]
    const slab = wrap(joints.filter((joint) => joint <= x).length - 1, joints.length)
    const toLeft = wrap(x - joints[slab], 1)
    const toRight = wrap(joints[(slab + 1) % joints.length] - x, 1)
    const toTop = y - top
    const toBottom = bottom - y
    const tone = random(48, row, slab)
    // Bedding lines run across each slab at a slant of its own.
    const slant = random(49, row, slab) * Math.PI
    const along = x * Math.cos(slant) + y * Math.sin(slant)
    const bed = 0.5 + 0.5 * Math.sin((along * 40 + bedding(x, y) * 6) * Math.PI)
    const color = shade(
        0.5 +
            (mottle(x, y) - 0.5) * 0.8 +
            (tone - 0.5) * 0.45 +
            (pits(x, y) - 0.5) * 0.25 +
            (grain(x, y) - 0.5) * 0.15 +
            (bed - 0.5) * 0.08
    )
    const edge = Math.min(toLeft, toRight, toTop, toBottom)
    if (edge < GROUT) return mix(color, COLOR.grout, 0.92)
    if (edge >= CHAMFER) return color
    // The chamfer: lit along the top and left, shaded along the bottom and right.
    const depth = (CHAMFER - edge) / (CHAMFER - GROUT)
    const lit = edge === toTop || edge === toLeft
    return mix(color, lit ? COLOR.pale : COLOR.grout, 0.6 * depth)
}

// A square tile `pixels` a side, each pixel `supersample` samples a side.
export function drawTable(pixels: number, supersample = 2): Raster {
    return rasterOf(pixels, pixels, 0, 0, (i, j) => {
        let color: Rgb = [0, 0, 0]
        for (let sj = 0; sj < supersample; sj++) {
            for (let si = 0; si < supersample; si++) {
                const sample = stoneAt(
                    (i + (si + 0.5) / supersample) / pixels,
                    (j + (sj + 0.5) / supersample) / pixels
                )
                color = mix(color, sample, 1 / (sj * supersample + si + 1))
            }
        }
        return [color, 1]
    })
}
