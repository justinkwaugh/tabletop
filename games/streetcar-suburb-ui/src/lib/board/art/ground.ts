// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The town's ground, seen from above and squashed by the view's tilt as the board draws it: each lot
// a raised tile of lawn with a soft rounded edge, one quiet green throughout, pale streets between
// them along every edge, so a line laid down one stands out, and a verge of the same lawn round the
// board. The tiles' edges are lit by the same sun as the houses.
import { TOWN } from '@tabletop/streetcar-suburb'
import {
    clamp,
    fractal2,
    linear,
    mix,
    noise2,
    random,
    rasterOf,
    scale,
    type Raster,
    type Rgb
} from './noise.js'
import { TOWN_LIGHT } from './townLight.js'
import { GRID_HALF, LOT_CORNER, STREET_HALF } from '../townSizes.js'

// In space widths: half a street's width, and a lot tile's height and the width of its rounded
// edge.
const TILE_HEIGHT = 0.014
const BEVEL = 0.016

const STREET = linear('#efe9da')
const LAWN = linear('#a9c47f')
const LAWN_DEEP = linear('#a4bf7a')
const VERGE = linear('#a9c47f')
const COPING = linear('#d8d0bc')

const ROW_STEP = Math.sqrt(3) / 2

// The board's spaces by row, for finding the nearest quickly.
const ROWS: number[][] = []
TOWN.cells.forEach((place, cell) => {
    ;(ROWS[place.row] ??= []).push(cell)
})

function nearestCell(x: number, y: number): number {
    const row = clamp(Math.round(y / ROW_STEP + 3.5), 0, ROWS.length - 1)
    let best = 0
    let bestDistance = Infinity
    for (let r = Math.max(0, row - 1); r <= Math.min(ROWS.length - 1, row + 1); r++) {
        for (const cell of ROWS[r]) {
            const at = TOWN.cells[cell].at
            const d = (at.x - x) ** 2 + (at.y - y) ** 2
            if (d < bestDistance) {
                bestDistance = d
                best = cell
            }
        }
    }
    return best
}

// Distance to a hexagon, points up, `apothem` from its centre to its flats; negative inside.
function hexagon(x: number, y: number, apothem: number): number {
    // Inigo Quilez's hexagon, turned a quarter so its points are up.
    let px = Math.abs(y)
    let py = Math.abs(x)
    const kx = -0.866025404
    const ky = 0.5
    const kz = 0.577350269
    const d = 2 * Math.min(kx * px + ky * py, 0)
    px -= d * kx
    py -= d * ky
    px -= clamp(px, -kz * apothem, kz * apothem)
    py -= apothem
    return Math.hypot(px, py) * Math.sign(py)
}

function roundedHexagon(x: number, y: number, apothem: number, radius: number): number {
    return hexagon(x, y, apothem - radius) - radius
}

type Spot = {
    // Distance in from the lot's kerb line (negative inside the lot).
    lot: number
    cell: number
    qx: number
    qy: number
    outside: boolean
}

function spotAt(x: number, y: number): Spot {
    const cell = nearestCell(x, y)
    const at = TOWN.cells[cell].at
    const qx = x - at.x
    const qy = y - at.y
    const edge = hexagon(qx, qy, 0.5)
    if (edge > STREET_HALF) {
        // Beyond the board's outer streets: the verge, its kerb facing the street.
        return { lot: STREET_HALF - edge, cell, qx, qy, outside: true }
    }
    return {
        lot: roundedHexagon(qx, qy, 0.5 - STREET_HALF, LOT_CORNER),
        cell,
        qx,
        qy,
        outside: false
    }
}

function heightOf(lot: number): number {
    // A tile rising from the street over its rounded edge.
    const t = clamp(-lot / BEVEL)
    return Math.sin((t * Math.PI) / 2) * TILE_HEIGHT
}

const mottle = fractal2(noise2(41), 4)
const broad = fractal2(noise2(47), 2)

function albedoAt(x: number, y: number, spot: Spot, rim: number): Rgb {
    if (rim < 0.04) return scale(COPING, 0.95 + 0.08 * mottle(x * 30, y * 30))
    if (spot.lot > 0) return scale(STREET, 0.96 + 0.06 * mottle(x * 25, y * 25))
    const tone = 0.95 + 0.08 * random(53, spot.cell)
    const base = spot.outside ? VERGE : mix(LAWN_DEEP, LAWN, clamp(0.4 + broad(x * 3, y * 3)))
    return scale(base, tone * (0.95 + 0.08 * mottle(x * 18, y * 18)))
}

function polygonDistance(points: readonly { x: number; y: number }[], x: number, y: number) {
    let inside = false
    let best = Infinity
    for (let k = 0, m = points.length - 1; k < points.length; m = k++) {
        const a = points[k]
        const b = points[m]
        if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x)
            inside = !inside
        const dx = b.x - a.x
        const dy = b.y - a.y
        const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy))
        best = Math.min(best, Math.hypot(x - a.x - t * dx, y - a.y - t * dy))
    }
    return inside ? best : -best
}

function shadeAt(x: number, y: number, spot: Spot): number {
    // The surface's slope from its heights about the point, against the same cell's kerb line.
    const e = 0.0012
    const at = TOWN.cells[spot.cell].at
    const lotAt = (px: number, py: number) =>
        spot.outside
            ? STREET_HALF - hexagon(px - at.x, py - at.y, 0.5)
            : roundedHexagon(px - at.x, py - at.y, 0.5 - STREET_HALF, LOT_CORNER)
    const dx = (heightOf(lotAt(x + e, y)) - heightOf(lotAt(x - e, y))) / (2 * e)
    const dy = (heightOf(lotAt(x, y + e)) - heightOf(lotAt(x, y - e))) / (2 * e)
    const length = Math.hypot(dx, dy, 1)
    const n = { x: -dx / length, y: -dy / length, z: 1 / length }
    const sun = TOWN_LIGHT.sun
    const diffuse = Math.max(0, n.x * sun.x + n.y * sun.y + n.z * sun.z)
    return diffuse
}

// `plate` in plan units; `region` in space widths on screen.
export function drawGround(
    plate: readonly { x: number; y: number }[],
    region: { x: number; y: number; width: number; height: number },
    depth: number,
    pixels: number,
    supersample = 2
): Raster {
    const width = Math.ceil(region.width * pixels)
    const height = Math.ceil(region.height * pixels)
    const { sunColor, sky } = TOWN_LIGHT
    return rasterOf(width, height, 0, 0, (i, j) => {
        let r = 0
        let g = 0
        let b = 0
        let cover = 0
        for (let sj = 0; sj < supersample; sj++) {
            for (let si = 0; si < supersample; si++) {
                const x = region.x + (i + (si + 0.5) / supersample) / pixels
                const y = -(region.y + (j + (sj + 0.5) / supersample) / pixels) / depth
                const rim = polygonDistance(plate, x, y)
                if (rim < 0) continue
                const spot = spotAt(x, y)
                const albedo = albedoAt(x, y, spot, rim)
                const lit = rim < 0.04 ? 0.8 : shadeAt(x, y, spot)
                const light = (c: number) => albedo[c] * (sunColor[c] * lit * 0.9 + sky[c] * 0.85)
                r += light(0)
                g += light(1)
                b += light(2)
                cover += 1
            }
        }
        if (cover === 0) return [[0, 0, 0], 0]
        return [[r / cover, g / cover, b / cover], cover / (supersample * supersample)]
    })
}

// The abstract set's printed board: the designer's lime spaces in three tones between white grid
// lines, on card, under a lamp that lights its far left most.
const LIMES = [linear('#cddd86'), linear('#d6e491'), linear('#c3d47c')]
const GRID = linear('#f7f6ef')
const CARD_EDGE = linear('#d9d2bd')
const card = fractal2(noise2(59), 4)
const fibres = fractal2(noise2(67), 2)

function printedAt(x: number, y: number, rim: number): Rgb {
    const tooth = 0.96 + 0.05 * card(x * 160, y * 160) + 0.02 * fibres(x * 30, y * 400)
    if (rim < 0.05) return scale(CARD_EDGE, tooth * (rim < 0.008 ? 0.85 : 1))
    const cell = nearestCell(x, y)
    const at = TOWN.cells[cell].at
    const edge = hexagon(x - at.x, y - at.y, 0.5)
    // The grid runs along every edge, and round the outside of the board.
    if (edge > -GRID_HALF) return scale(GRID, tooth)
    const place = TOWN.cells[cell]
    const tone = LIMES[(place.row + place.column * 2) % 3]
    return scale(tone, tooth)
}

export function drawPrintedBoard(
    plate: readonly { x: number; y: number }[],
    region: { x: number; y: number; width: number; height: number },
    depth: number,
    pixels: number,
    supersample = 2
): Raster {
    const width = Math.ceil(region.width * pixels)
    const height = Math.ceil(region.height * pixels)
    const lamp = { x: -2.5, y: 2.2 }
    return rasterOf(width, height, 0, 0, (i, j) => {
        let r = 0
        let g = 0
        let b = 0
        let cover = 0
        for (let sj = 0; sj < supersample; sj++) {
            for (let si = 0; si < supersample; si++) {
                const x = region.x + (i + (si + 0.5) / supersample) / pixels
                const y = -(region.y + (j + (sj + 0.5) / supersample) / pixels) / depth
                const rim = polygonDistance(plate, x, y)
                if (rim < 0) continue
                const albedo = printedAt(x, y, rim)
                const reach = Math.hypot(x - lamp.x, y - lamp.y)
                const light = 0.78 + 0.32 * Math.exp(-(reach * reach) / 60)
                r += albedo[0] * light
                g += albedo[1] * light
                b += albedo[2] * light
                cover += 1
            }
        }
        if (cover === 0) return [[0, 0, 0], 0]
        return [[r / cover, g / cover, b / cover], cover / (supersample * supersample)]
    })
}
