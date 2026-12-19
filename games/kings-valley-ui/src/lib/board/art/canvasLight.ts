// The Trident's table: a war tent's canvas dyed the riverlands' blue-grey, a plain weave with
// slubbed threads and faint stains, dark enough that the board and the panels stand out on it.
// The picture repeats edge to edge across the page, so every noise in it repeats over the tile,
// and the weave has a whole, even number of threads to it.
// Only the /looks page runs this.
import {
    drawTile,
    linearChannel,
    smoothstep,
    tiledFractal,
    type Raster,
    type Rgb
} from './noise.js'

// sRGB, as the canvas was matched by eye.
const DYE = { dark: [31, 39, 48], light: [69, 85, 103] }
const THREADS = 86
const WANDER = 6

const warpWander = tiledFractal(41, 4, 4, 3)
const weftWander = tiledFractal(42, 4, 4, 3)
const stains = tiledFractal(43, 2, 2, 4)
const slubs = tiledFractal(44, 8, 128, 2)

function canvasAt(x: number, y: number): Rgb {
    const warp = 0.5 + 0.5 * Math.sin(x * 2 * Math.PI * THREADS + warpWander(x, y) * WANDER)
    const weft = 0.5 + 0.5 * Math.sin(y * 2 * Math.PI * THREADS + weftWander(x, y) * WANDER)
    const over = (Math.floor(x * THREADS) + Math.floor(y * THREADS)) % 2 === 1
    const weave = over ? warp : weft
    const tone = 0.35 + 0.35 * slubs(x, y)
    const light = (0.85 + 0.2 * smoothstep(0.25, 0.85, stains(x, y))) * (0.7 + 0.45 * weave)
    const channel = (k: number) =>
        linearChannel(((DYE.dark[k] + (DYE.light[k] - DYE.dark[k]) * tone) / 255) * light)
    return [channel(0), channel(1), channel(2)]
}

export function drawCanvas(pixels: number, supersample = 2): Raster {
    return drawTile(pixels, supersample, canvasAt)
}
