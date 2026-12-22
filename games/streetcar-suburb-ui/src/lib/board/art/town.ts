// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
import { HouseColor, TOWN } from '@tabletop/streetcar-suburb'
import {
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
    type Rgb,
    type Vec
} from './noise.js'
import {
    box,
    gable,
    renderLook,
    scaled,
    Scene,
    vec,
    type LookBox,
    type Paint,
    type Plane,
    type Projection,
    type Solid
} from './raytrace.js'

type Palette = { wall: Rgb; roof: Rgb; trim: Rgb; door: Rgb }

const TRIM = linear('#f3efe6')
const GLASS = linear('#27313d')
const GLASS_LIT = linear('#4a5a6a')

const HOUSE_PALETTES: Record<HouseColor, Palette> = {
    [HouseColor.Blue]: {
        wall: linear('#6f9bcb'),
        roof: linear('#2b5a99'),
        trim: TRIM,
        door: linear('#8c2f25')
    },
    [HouseColor.Yellow]: {
        wall: linear('#efcd62'),
        roof: linear('#c88d1f'),
        trim: TRIM,
        door: linear('#2f5c3a')
    },
    [HouseColor.Black]: {
        wall: linear('#3e4147'),
        roof: linear('#1b1d21'),
        trim: linear('#d8d3c8'),
        door: linear('#8c2f25')
    },
    [HouseColor.White]: {
        wall: linear('#f6f3ec'),
        roof: linear('#dcd8d0'),
        trim: linear('#ffffff'),
        door: linear('#2b4a6e')
    }
}

type Facade = { wall: Rgb; cornice: Rgb; roof: Rgb; awning: Rgb; stripe: Rgb }

const FACADES: Record<HouseColor, Facade> = {
    [HouseColor.Blue]: {
        wall: linear('#4d7bb1'),
        cornice: linear('#eef0f2'),
        roof: linear('#3a6398'),
        awning: linear('#2b5a99'),
        stripe: TRIM
    },
    [HouseColor.Yellow]: {
        wall: linear('#dcb04a'),
        cornice: linear('#f6eedb'),
        roof: linear('#c4972f'),
        awning: linear('#c88d1f'),
        stripe: TRIM
    },
    [HouseColor.Black]: {
        wall: linear('#35383e'),
        cornice: linear('#b9b4aa'),
        roof: linear('#26282c'),
        awning: linear('#1b1d21'),
        stripe: linear('#9a958c')
    },
    [HouseColor.White]: {
        wall: linear('#ece7db'),
        cornice: linear('#fbfaf6'),
        roof: linear('#d8d3c6'),
        awning: linear('#bdb6a6'),
        stripe: linear('#ffffff')
    }
}

const grain = fractal2(noise2(17), 3)

// Where on a wall a point lies: across it, left to right as you face it, and up it.
function wallCoordinates(p: Vec, n: Vec): { u: number; z: number } {
    if (Math.abs(n.y) > Math.abs(n.x)) return { u: n.y < 0 ? p.x : -p.x, z: p.z }
    return { u: n.x > 0 ? p.y : -p.y, z: p.z }
}

function inRect(u: number, z: number, u0: number, u1: number, z0: number, z1: number): boolean {
    return u >= u0 && u <= u1 && z >= z0 && z <= z1
}

// A window with its frame: glass inside a trim border, a sash across its middle.
function windowAt(
    u: number,
    z: number,
    centre: number,
    width: number,
    z0: number,
    z1: number,
    frame = 0.008
): Rgb | undefined {
    const u0 = centre - width / 2
    const u1 = centre + width / 2
    if (!inRect(u, z, u0 - frame, u1 + frame, z0 - frame, z1 + frame)) return undefined
    if (!inRect(u, z, u0, u1, z0, z1)) return TRIM
    if (Math.abs(z - (z0 + z1) / 2) < frame * 0.4) return TRIM
    // A pale reflection across the upper panes.
    return mix(GLASS, GLASS_LIT, smoothstep(z0, z1, z) * 0.7)
}

function siding(color: Rgb, z: number, p: Vec): Rgb {
    const board = (z / 0.018) % 1
    const groove = board < 0.12 ? 0.82 : 1
    return scale(color, groove * (0.97 + 0.06 * grain(p.x * 60, p.z * 60 + p.y * 60)))
}

function shingles(color: Rgb, p: Vec): Rgb {
    const row = Math.floor(p.z / 0.02)
    const offset = (row % 2) * 0.5
    const along = (Math.abs(p.x) + Math.abs(p.y)) / 0.03 + offset
    const seam = along % 1 < 0.08 ? 0.86 : 1
    const course = (p.z / 0.02) % 1 < 0.15 ? 0.8 : 1
    const jitter = 0.92 + 0.16 * random(31, row, Math.floor(along))
    return scale(color, seam * course * jitter)
}

// Where each window and door goes, across the front and across the sides.
type HouseWalls = {
    front: { windows: number[]; door?: number }
    side: { windows: number[]; door?: number }
}

function housePaint(palette: Palette, walls: HouseWalls, body: { y0: number }): Paint {
    return ({ p, n }) => {
        if (n.z > 0.9) return { color: shingles(palette.roof, p) }
        const { u, z } = wallCoordinates(p, n)
        const front = n.y < -0.9 && p.y < body.y0 + 0.01
        const layout = front ? walls.front : walls.side
        if (front && layout.door !== undefined) {
            const door = layout.door
            if (inRect(u, z, door - 0.026, door + 0.026, 0, 0.108)) {
                if (!inRect(u, z, door - 0.018, door + 0.018, 0, 0.1))
                    return { color: palette.trim }
                return { color: palette.door, shine: 0.05 }
            }
        }
        for (const centre of layout.windows) {
            const glass = windowAt(u, z, centre, 0.042, 0.05, 0.112)
            if (glass) return { color: glass, shine: glass === TRIM ? 0 : 0.25 }
        }
        // Corner boards and the sill line under the eaves.
        if (z > 0.135) return { color: palette.trim }
        return { color: siding(palette.wall, z, p) }
    }
}

// `attic` is where across the gable ends their small window goes, if they have one.
function roofPaint(palette: Palette, attic?: number): Paint {
    return ({ p, n }) => {
        if (n.z > 0.05) return { color: shingles(palette.roof, p) }
        if (n.z < -0.5) return { color: scale(palette.trim, 0.8) }
        const { u, z } = wallCoordinates(p, n)
        if (attic !== undefined) {
            const centre = n.y < -0.5 || n.x > 0.5 ? attic : -attic
            const glass = windowAt(u, z, centre, 0.032, 0.19, 0.235)
            if (glass) return { color: glass }
        }
        return { color: siding(palette.wall, z, p) }
    }
}

function solid(planes: Plane[], paint: Paint): Solid {
    return { kind: 'convex', planes, paint }
}

const plain =
    (color: Rgb): Paint =>
    () => ({ color })

function chimney(x: number, y: number, top: number): Solid {
    const brick = linear('#8a4b3a')
    return solid(box(x - 0.02, x + 0.02, y - 0.02, y + 0.02, 0.18, top), ({ p, n }) => {
        if (n.z > 0.9) return { color: scale(brick, 0.4) }
        const row = Math.floor(p.z / 0.012)
        const mortar = (p.z / 0.012) % 1 < 0.15
        return { color: mortar ? linear('#b8ada0') : scale(brick, 0.9 + 0.2 * random(5, row)) }
    })
}

// A porch along the front: its floor, its roof and two posts.
function porch(x0: number, x1: number, y: number, palette: Palette): Solid[] {
    const deck = linear('#a28567')
    return [
        solid(box(x0, x1, y - 0.05, y, 0, 0.018), plain(deck)),
        solid(box(x0 - 0.008, x1 + 0.008, y - 0.058, y, 0.1, 0.112), ({ n }) => ({
            color: n.z > 0.5 ? shingles(palette.roof, vec(0, 0, 0.1)) : palette.trim
        })),
        solid(box(x0, x0 + 0.01, y - 0.05, y - 0.04, 0.018, 0.1), plain(palette.trim)),
        solid(box(x1 - 0.01, x1, y - 0.05, y - 0.04, 0.018, 0.1), plain(palette.trim))
    ]
}

function houseSolids(color: HouseColor, style: number): Solid[] {
    const palette = HOUSE_PALETTES[color]
    switch (style) {
        case 0: {
            // Long side to the street, ridge across, a porch before the door.
            const walls: HouseWalls = {
                front: { windows: [-0.105, 0.1], door: -0.01 },
                side: { windows: [0] }
            }
            return [
                solid(
                    box(-0.16, 0.16, -0.11, 0.12, 0, 0.15),
                    housePaint(palette, walls, { y0: -0.11 })
                ),
                solid(gable(-0.185, 0.185, -0.145, 0.155, 0.135, 0.29), roofPaint(palette, 0.005)),
                chimney(0.09, 0.05, 0.33),
                ...porch(-0.07, 0.05, -0.11, palette)
            ]
        }
        case 1: {
            // Gable end to the street, deeper than wide.
            const walls: HouseWalls = {
                front: { windows: [-0.075, 0.075] },
                side: { windows: [-0.07, 0.07] }
            }
            return [
                solid(
                    box(-0.13, 0.13, -0.15, 0.14, 0, 0.15),
                    housePaint(palette, walls, { y0: -0.15 })
                ),
                solid(gable(-0.155, 0.155, -0.17, 0.16, 0.135, 0.31, true), roofPaint(palette, 0)),
                chimney(-0.07, 0.07, 0.34),
                ...porch(-0.05, 0.05, -0.15, palette)
            ]
        }
        default: {
            // A cross-gabled house: a wing comes forward on the left.
            const main: HouseWalls = {
                front: { windows: [0.1], door: 0.03 },
                side: { windows: [0.03] }
            }
            const wing: HouseWalls = { front: { windows: [0] }, side: { windows: [-0.06] } }
            return [
                solid(
                    box(-0.17, 0.16, -0.06, 0.13, 0, 0.15),
                    housePaint(palette, main, { y0: -0.06 })
                ),
                solid(gable(-0.19, 0.185, -0.09, 0.16, 0.135, 0.29), roofPaint(palette)),
                {
                    kind: 'convex',
                    planes: box(-0.17, -0.045, -0.16, -0.06, 0, 0.15),
                    paint: housePaint(palette, wing, { y0: -0.16 })
                },
                solid(
                    gable(-0.19, -0.025, -0.18, -0.02, 0.135, 0.27, true),
                    roofPaint(palette, -0.1075)
                ),
                chimney(0.1, 0.07, 0.33)
            ]
        }
    }
}

const LEAF = linear('#4f7d3a')
const LEAF_DARK = linear('#2f5426')
const leafNoise = fractal2(noise2(23), 4)

function yardSolids(seed: number): Solid[] {
    const hedge: Paint = ({ p }) => ({
        color: mix(LEAF_DARK, LEAF, leafNoise(p.x * 70 + p.z * 40, p.y * 70 + p.z * 40))
    })
    const bumps = (p: Vec, n: Vec): Vec => {
        const k = 90
        const dx = leafNoise(p.x * k + 3.1, p.y * k + p.z * k) - 0.5
        const dy = leafNoise(p.y * k + 7.7, p.z * k + p.x * k) - 0.5
        const bent = { x: n.x + dx * 0.9, y: n.y + dy * 0.9, z: n.z + (dx + dy) * 0.3 }
        const length = Math.hypot(bent.x, bent.y, bent.z)
        return { x: bent.x / length, y: bent.y / length, z: bent.z / length }
    }
    const left = random(seed, 1) < 0.5
    const treeX = left ? -0.285 : 0.285
    return [
        { kind: 'convex', planes: box(-0.26, 0.26, 0.24, 0.28, 0, 0.055), paint: hedge, bumps },
        { kind: 'convex', planes: box(-0.34, -0.3, -0.12, 0.24, 0, 0.055), paint: hedge, bumps },
        { kind: 'convex', planes: box(0.3, 0.34, -0.12, 0.24, 0, 0.055), paint: hedge, bumps },
        solid(box(treeX - 0.012, treeX + 0.012, 0.158, 0.182, 0, 0.17), plain(linear('#5b4330'))),
        {
            kind: 'sphere',
            c: vec(treeX, 0.17, 0.22),
            r: 0.075,
            paint: ({ p }) => ({
                color: mix(
                    LEAF_DARK,
                    LEAF,
                    0.35 + 0.8 * leafNoise(p.x * 60 + p.z * 30, p.y * 60 - p.z * 30)
                )
            }),
            bumps
        }
    ]
}

// One storey of a building, and the plinth it stands on.
export const STOREY = 0.19
const PLINTH = 0.04

function buildingPaint(facade: Facade, height: number): Paint {
    const top = PLINTH + height * STOREY
    return ({ p, n }) => {
        if (n.z > 0.9) {
            const tar = 0.9 + 0.12 * grain(p.x * 50, p.y * 50)
            return { color: scale(facade.roof, tar) }
        }
        const { u, z } = wallCoordinates(p, n)
        if (z < PLINTH) return { color: scale(facade.cornice, 0.72) }
        if (z > top - 0.012) return { color: facade.cornice }
        const storey = Math.floor((z - PLINTH) / STOREY)
        const within = z - PLINTH - storey * STOREY
        const front = n.y < -0.9
        const across = Math.abs(n.y) > 0.9 ? 0.46 : 0.38
        if (storey === 0 && front) {
            // The shop front: a wide window with a door at its right.
            if (inRect(u, within, 0.1, 0.165, 0.0, 0.125)) {
                if (!inRect(u, within, 0.11, 0.155, 0.0, 0.115)) return { color: TRIM }
                return { color: scale(GLASS, 1.3), shine: 0.2 }
            }
            const glass = windowAt(u, within, -0.045, 0.24, 0.02, 0.11, 0.01)
            if (glass) return { color: glass, shine: glass === TRIM ? 0 : 0.3 }
        } else {
            const columns = across > 0.4 ? 3 : 2
            for (let k = 0; k < columns; k++) {
                const centre = -across / 2 + ((k + 0.5) * across) / columns
                const glass = windowAt(u, within, centre, 0.055, 0.05, 0.135)
                if (glass) return { color: glass, shine: glass === TRIM ? 0 : 0.3 }
            }
        }
        // A string course between storeys.
        if (within < 0.012 && storey > 0) return { color: scale(facade.cornice, 0.9) }
        const brick =
            0.94 +
            0.1 *
                random(
                    9,
                    Math.floor(z / 0.014),
                    Math.floor(u / 0.03 + (Math.floor(z / 0.014) % 2) * 0.5)
                )
        return { color: scale(facade.wall, brick) }
    }
}

function awning(facade: Facade, y: number): Solid {
    const out = 0.08
    const from = { y, z: 0.205 }
    const to = { y: y - out, z: 0.15 }
    const dy = to.y - from.y
    const dz = to.z - from.z
    const length = Math.hypot(dy, dz)
    const n = vec(0, -dz / length, dy / length)
    const up = n.z > 0 ? n : vec(0, -n.y, -n.z)
    const planes: Plane[] = [
        { n: vec(1, 0, 0), d: 0.21 },
        { n: vec(-1, 0, 0), d: 0.21 },
        { n: vec(0, 1, 0), d: y },
        { n: vec(0, -1, 0), d: -(y - out) },
        { n: up, d: up.y * from.y + up.z * from.z },
        { n: vec(0, -up.y, -up.z), d: -(up.y * from.y + up.z * (from.z - 0.012)) }
    ]
    return solid(planes, ({ p }) => {
        const stripe = Math.floor((p.x + 0.21) / 0.035) % 2 === 0
        return { color: stripe ? facade.awning : facade.stripe }
    })
}

function buildingSolids(color: HouseColor, height: number): Solid[] {
    const facade = FACADES[color]
    const top = PLINTH + height * STOREY
    const solids: Solid[] = [
        solid(box(-0.23, 0.23, -0.19, 0.19, 0, top), buildingPaint(facade, height)),
        solid(box(-0.245, 0.245, -0.205, 0.205, top, top + 0.03), ({ n }) => ({
            color: n.z > 0.9 ? scale(facade.roof, 1.15) : facade.cornice
        })),
        awning(facade, -0.19)
    ]
    if (height >= 2) {
        // A stair hut on the roof.
        solids.push(
            solid(box(0.04, 0.15, 0.02, 0.13, top + 0.03, top + 0.1), ({ n }) => ({
                color: n.z > 0.9 ? scale(facade.roof, 0.8) : scale(facade.cornice, 0.85)
            }))
        )
    }
    return solids
}

// The pieces were modelled small; these fill their lots, clear of the sidewalks.
const HOUSE_SCALE = 1.22
const BUILDING_SCALE = 1.15

export function lookBox(projection: Projection, height: number): LookBox {
    return {
        left: -0.5,
        right: 0.62,
        top: -(0.36 * projection.depth + height * projection.rise) - 0.12,
        bottom: 0.34 * projection.depth + 0.06
    }
}

export function drawHouse(
    color: HouseColor,
    style: number,
    settled: boolean,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const solids = [
        ...scaled(houseSolids(color, style), HOUSE_SCALE),
        ...(settled ? yardSolids(style * 7 + 3) : [])
    ]
    return renderLook(new Scene(solids), projection, lookBox(projection, 0.5), pixels, supersample)
}

export function drawBuilding(
    color: HouseColor,
    height: number,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const tallest = (PLINTH + height * STOREY + 0.11) * BUILDING_SCALE
    return renderLook(
        new Scene(scaled(buildingSolids(color, height), BUILDING_SCALE)),
        projection,
        lookBox(projection, tallest),
        pixels,
        supersample
    )
}

// The town's ground: lawns, sidewalks and the streets along every edge, seen at `depth`, over the
// plate's box on screen, in space widths.
export const STREET_HALF = 0.085
const CURB = 0.011
const SIDEWALK = 0.04

const ASPHALT = linear('#55585d')
const CURB_STONE = linear('#c3c0b8')
const PAVEMENT = linear('#b9b4a8')
const LAWN = linear('#7ea558')
const LAWN_DARK = linear('#5f8a43')
const VERGE_GRASS = linear('#6d9a4c')
const RIM = linear('#a89a7f')

const FLAT_NORMALS = Array.from({ length: 6 }, (_, k) => ({
    x: Math.cos((k * Math.PI) / 3),
    y: Math.sin((k * Math.PI) / 3)
}))

const asphaltGrain = fractal2(noise2(41), 4)
const lawnGrain = fractal2(noise2(43), 5)
const patchy = fractal2(noise2(47), 3)

export function streetDistance(
    x: number,
    y: number
): { distance: number; cell: number; inside: boolean } {
    let best = 0
    let bestDistance = Infinity
    TOWN.cells.forEach((place, cell) => {
        const d = (place.at.x - x) ** 2 + (place.at.y - y) ** 2
        if (d < bestDistance) {
            bestDistance = d
            best = cell
        }
    })
    const centre = TOWN.cells[best].at
    const qx = x - centre.x
    const qy = y - centre.y
    const reach = Math.max(...FLAT_NORMALS.map((u) => qx * u.x + qy * u.y))
    return { distance: Math.abs(0.5 - reach), cell: best, inside: reach <= 0.5 }
}

function groundAt(x: number, y: number, rimDistance: number): Rgb {
    const { distance, cell, inside } = streetDistance(x, y)
    if (rimDistance < 0.035) {
        const stone = 0.9 + 0.15 * asphaltGrain(x * 40, y * 40)
        return scale(RIM, rimDistance < 0.006 ? stone * 0.75 : stone)
    }
    if (distance < STREET_HALF) {
        const wear = 0.9 + 0.18 * asphaltGrain(x * 55, y * 55) + 0.05 * patchy(x * 6, y * 6)
        // The wheel tracks are a little darker.
        const track = Math.abs(Math.abs(distance) - STREET_HALF * 0.5) < 0.012 ? 0.94 : 1
        return scale(ASPHALT, wear * track)
    }
    if (distance < STREET_HALF + CURB)
        return scale(CURB_STONE, 0.95 + 0.08 * asphaltGrain(x * 80, y * 80))
    if (distance < STREET_HALF + CURB + SIDEWALK) {
        const slab = ((((x + y * 0.7) / 0.06) % 1) + 1) % 1 < 0.07 ? 0.88 : 1
        return scale(PAVEMENT, slab * (0.95 + 0.08 * asphaltGrain(x * 70 + 9, y * 70)))
    }
    const base = inside ? LAWN : VERGE_GRASS
    const tone = 0.92 + 0.16 * random(53, cell)
    const blades = lawnGrain(x * 90, y * 90)
    const mown = inside
        ? Math.floor((x + y * 0.2 + cell * 0.013) / 0.07) % 2 === 0
            ? 1.03
            : 0.97
        : 1
    return scale(
        mix(LAWN_DARK, base, 0.45 + 0.75 * blades + 0.2 * patchy(x * 4, y * 4)),
        tone * mown
    )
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
    const sun = 0.92
    return rasterOf(width, height, 0, 0, (i, j) => {
        let color: Rgb = [0, 0, 0]
        let cover = 0
        for (let sj = 0; sj < supersample; sj++) {
            for (let si = 0; si < supersample; si++) {
                const sx = region.x + (i + (si + 0.5) / supersample) / pixels
                const sy = region.y + (j + (sj + 0.5) / supersample) / pixels
                const x = sx
                const y = -sy / depth
                const rim = polygonDistance(plate, x, y)
                if (rim < 0) continue
                const sample = scale(groundAt(x, y, rim), sun)
                color = [color[0] + sample[0], color[1] + sample[1], color[2] + sample[2]]
                cover += 1
            }
        }
        if (cover === 0) return [[0, 0, 0], 0]
        return [scale(color, 1 / cover), cover / (supersample * supersample)]
    })
}
