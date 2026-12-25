// The grounds of the table round the board, in tiles that repeat without a seam: the causeway's
// plaster and a garden plot's furrowed soil. Only scripts/render-looks.mjs runs this, through the
// /looks page; rerun it after changing either.
import { type Bitmap, clamp, linear, mix, noise2, paint, type Rgb, smoothstep } from './light.js'

const PIXELS = 2
const BLACK: Rgb = [0, 0, 0]
const WHITE: Rgb = [1, 1, 1]

type Size = { width: number; height: number }

// Noise over a tile, `across` by `down` cells of it, which repeats without a seam.
function tileNoise(seed: number, tile: Size, across: number, down: number) {
    const noise = noise2(seed, across, down)
    return (x: number, y: number) => noise((x / tile.width) * across, (y / tile.height) * down)
}

const shaded = (base: Rgb, shade: number) =>
    mix(base, shade > 0 ? WHITE : BLACK, clamp(Math.abs(shade)))

// Lime plaster: pale, trowelled in long strokes, pitted with fine grain.
const PLASTER_TILE: Size = { width: 320, height: 180 }
export function renderPlaster(): Bitmap {
    const base = linear('#d9d3c4')
    const strokes = tileNoise(41, PLASTER_TILE, 11, 23)
    const mottle = tileNoise(43, PLASTER_TILE, 27, 15)
    const grain = tileNoise(47, PLASTER_TILE, 183, 103)
    const pits = tileNoise(53, PLASTER_TILE, 107, 60)
    return paint({ x: 0, y: 0, ...PLASTER_TILE }, PIXELS, (x, y) => ({
        color: shaded(
            base,
            (strokes(x, y) - 0.5) * 0.09 +
                (mottle(x, y) - 0.5) * 0.1 +
                (grain(x, y) - 0.5) * 0.17 -
                smoothstep(0.8, 0.95, pits(x, y)) * 0.12
        ),
        alpha: 1
    }))
}

// A plot's black lake mud, dug in furrows this far apart: faint ones, as a player's temples and
// score are read over them.
const FURROW = 17
const SOIL_TILE: Size = { width: 272, height: FURROW * 6 }
export function renderSoil(): Bitmap {
    const [mud, trench, crumb] = ['#3d2b1e', '#37271b', '#453223'].map(linear)
    const wander = tileNoise(61, SOIL_TILE, 11, 6)
    const lumps = tileNoise(67, SOIL_TILE, 47, 19)
    const clods = tileNoise(71, SOIL_TILE, 83, 37)
    const crumbs = tileNoise(73, SOIL_TILE, 151, 61)
    return paint({ x: 0, y: 0, ...SOIL_TILE }, PIXELS, (x, y) => {
        const rough = lumps(x, y) * 0.5 + clods(x, y) * 0.3 + crumbs(x, y) * 0.2
        const along = ((y + (wander(x, y) - 0.5) * 7 + (rough - 0.5) * 9) / FURROW) * 2 * Math.PI
        // 0 on a ridge, 1 at the bottom of a furrow.
        const depth = 0.5 - 0.5 * Math.cos(along)
        const dug = mix(mud, trench, smoothstep(0.35, 0.9, depth) * 0.3)
        return {
            color: mix(dug, crumb, smoothstep(0.55, 0.75, rough) * (1 - depth) * 0.5),
            alpha: 1
        }
    })
}
