// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The town's single-family houses: clapboard walls in the house's colour under shingle roofs, with
// sashed windows, a door, a chimney and a path to the street. A settled house, next to a building,
// has a hedge round the back of its lot and a tree.
import { HouseColor } from '@tabletop/streetcar-suburb'
import {
    clamp,
    fractal3,
    linear,
    mix,
    noise3,
    normalize,
    random,
    smoothstep,
    type Raster,
    type Rgb,
    type Vec
} from './noise.js'
import {
    block,
    DAYLIGHT,
    gableEnd,
    gableRoof,
    hit,
    lookRegion,
    nearer,
    renderSdf,
    roundCylinder,
    smoothMin,
    sphere,
    type Field,
    type Hit,
    type Material,
    type Projection,
    type Texture
} from './sdf.js'

export const M = {
    wall: 0,
    trim: 1,
    glass: 2,
    roof: 3,
    door: 4,
    brick: 5,
    deck: 6,
    path: 7,
    leaf: 8,
    bark: 9
} as const

const matte = (hex: string, rest: Partial<Material> = {}): Material => ({
    albedo: linear(hex),
    specular: 0.04,
    shininess: 20,
    sheen: 0.02,
    reflect: 0.03,
    ...rest
})

export const GLASS: Material = {
    albedo: linear('#22303d'),
    specular: 1.2,
    shininess: 120,
    sheen: 0.05,
    reflect: 0.8,
    mirror: 0.4
}
export const LEAF = matte('#4f7a36', { sheen: 0.03 })
export const BARK = matte('#5a4332')

type Palette = { wall: string; roof: string; trim: string; door: string }

const PALETTES: Record<HouseColor, Palette> = {
    [HouseColor.Blue]: { wall: '#4f86c9', roof: '#3c4a5e', trim: '#f2efe8', door: '#9b3328' },
    [HouseColor.Yellow]: { wall: '#f0c64a', roof: '#6e5540', trim: '#f6f2e6', door: '#2f5f3b' },
    [HouseColor.Black]: { wall: '#34373d', roof: '#26282c', trim: '#e2ddd2', door: '#b03a2b' },
    [HouseColor.White]: { wall: '#f2efe8', roof: '#6c7077', trim: '#ffffff', door: '#2d4f78' }
}

function materials(color: HouseColor): Material[] {
    const palette = PALETTES[color]
    return [
        matte(palette.wall, { specular: 0.06 }),
        matte(palette.trim, { specular: 0.08 }),
        GLASS,
        matte(palette.roof, { specular: 0.05, sheen: 0.03 }),
        matte(palette.door, { specular: 0.25, shininess: 40, sheen: 0.06 }),
        matte('#7a4636'),
        matte('#9c7a58'),
        matte('#a8a397'),
        LEAF,
        BARK
    ]
}

// A window or door let into a wall facing `facing`: the pane sits `depth` in, framed in trim.
type Opening = {
    facing: 'front' | 'back' | 'left' | 'right'
    at: number
    z0: number
    z1: number
    half: number
    door?: boolean
}

type HousePlan = {
    // The body's walls, from x0 to x1 and y0 to y1, under eaves at `eaves`.
    x0: number
    x1: number
    y0: number
    y1: number
    eaves: number
    ridge: number
    alongY: boolean
    openings: Opening[]
}

const OVERHANG = 0.026
const ROOF_SLAB = 0.018
const RECESS = 0.011

function openingCut(p: Vec, plan: HousePlan, o: Opening): { cut: number; back: boolean } {
    const zc = (o.z0 + o.z1) / 2
    const hz = (o.z1 - o.z0) / 2
    let across: number
    let into: number
    switch (o.facing) {
        case 'front':
            across = p.x - o.at
            into = p.y - plan.y0
            break
        case 'back':
            across = p.x - o.at
            into = plan.y1 - p.y
            break
        case 'left':
            across = p.y - o.at
            into = p.x - plan.x0
            break
        case 'right':
            across = p.y - o.at
            into = plan.x1 - p.x
            break
    }
    const cut = Math.max(
        Math.abs(across) - o.half,
        Math.abs(p.z - zc) - hz,
        into - RECESS,
        -into - 0.02
    )
    return { cut, back: into > RECESS * 0.6 }
}

// The body, its gable ends, its roof and its windows.
function houseBody(p: Vec, plan: HousePlan): Hit {
    const { x0, x1, y0, y1, eaves, ridge, alongY } = plan
    let walls = block(p, x0, x1, y0, y1, 0, eaves, 0.004)
    walls = Math.min(walls, gableEnd(p, x0, x1, y0, y1, eaves - 0.001, ridge, alongY))
    let result = hit(walls, M.wall)
    for (const o of plan.openings) {
        const { cut, back } = openingCut(p, plan, o)
        if (-cut > result.distance) {
            result = hit(-cut, back ? (o.door ? M.door : M.glass) : M.trim)
        }
    }
    // A sash bar across each window's middle, and the sill below it.
    for (const o of plan.openings) {
        if (o.door) continue
        const zc = (o.z0 + o.z1) / 2
        const out =
            o.facing === 'front'
                ? plan.y0 - p.y
                : o.facing === 'back'
                  ? p.y - plan.y1
                  : o.facing === 'left'
                    ? plan.x0 - p.x
                    : p.x - plan.x1
        const across = o.facing === 'front' || o.facing === 'back' ? p.x - o.at : p.y - o.at
        const sash = Math.max(
            Math.abs(across) - o.half,
            Math.abs(p.z - zc) - 0.0035,
            out + RECESS - 0.002,
            -out - 0.002
        )
        const sill = Math.max(
            Math.abs(across) - o.half - 0.008,
            Math.abs(p.z - o.z0 + 0.004) - 0.004,
            out - 0.012,
            -out - 0.005
        )
        result = nearer(result, hit(Math.min(sash, sill), M.trim))
    }
    const run = alongY ? (x1 - x0) / 2 : (y1 - y0) / 2
    const slope = (ridge - eaves) / run
    const lift = ROOF_SLAB * 0.9
    const roof = gableRoof(
        p,
        x0 - (alongY ? OVERHANG : OVERHANG * 0.6),
        x1 + (alongY ? OVERHANG : OVERHANG * 0.6),
        y0 - (alongY ? OVERHANG * 0.6 : OVERHANG),
        y1 + (alongY ? OVERHANG * 0.6 : OVERHANG),
        eaves - OVERHANG * slope + lift,
        ridge + lift,
        ROOF_SLAB,
        alongY
    )
    return nearer(result, hit(roof, M.roof))
}

function chimney(p: Vec, x: number, y: number, z0: number, z1: number): Hit {
    const stack = block(p, x - 0.021, x + 0.021, y - 0.021, y + 0.021, z0, z1, 0.002)
    const cap = block(p, x - 0.026, x + 0.026, y - 0.026, y + 0.026, z1 - 0.012, z1, 0.002)
    return hit(Math.min(stack, cap), M.brick)
}

// A porch before the door: its floor, two posts and a roof.
function porch(p: Vec, x0: number, x1: number, y: number, depth: number, top: number): Hit {
    const floor = hit(block(p, x0, x1, y - depth, y, 0, 0.022, 0.003), M.deck)
    const steps = hit(
        block(
            p,
            (x0 + x1) / 2 - 0.035,
            (x0 + x1) / 2 + 0.035,
            y - depth - 0.022,
            y - depth,
            0,
            0.011,
            0.002
        ),
        M.deck
    )
    const posts = Math.min(
        block(p, x0 + 0.004, x0 + 0.016, y - depth + 0.004, y - depth + 0.016, 0.022, top, 0.002),
        block(p, x1 - 0.016, x1 - 0.004, y - depth + 0.004, y - depth + 0.016, 0.022, top, 0.002)
    )
    const roof = block(
        p,
        x0 - 0.012,
        x1 + 0.012,
        y - depth - 0.014,
        y + 0.002,
        top,
        top + 0.014,
        0.003
    )
    return nearer(nearer(floor, steps), nearer(hit(posts, M.trim), hit(roof, M.roof)))
}

const foliage = fractal3(noise3(71), 4)

function bush(p: Vec, c: Vec, r: number): number {
    return sphere(p, c, r) - 0.008 * (foliage(p.x * 60, p.y * 60, p.z * 60) - 0.5)
}

// The lot's own hexagon, points up, drawn in to `inset` from its flats.
function lotHexagon(x: number, y: number, inset: number): number {
    const r = 0.5 - inset
    let d = -Infinity
    for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3
        d = Math.max(d, x * Math.cos(a) + y * Math.sin(a) - r)
    }
    return d
}

// Round the back and sides of the lot, open to the street in front.
function hedge(p: Vec): number {
    const ring = Math.abs(lotHexagon(p.x, p.y, 0.16)) - 0.022
    const open = -0.08 - p.y
    const height = p.z - 0.055
    return (
        Math.max(ring, open, height, -p.z) - 0.006 * (foliage(p.x * 50, p.y * 50, p.z * 50) - 0.5)
    )
}

function tree(p: Vec, x: number, y: number): Hit {
    const trunk = roundCylinder({ x: p.x - x, y: p.y - y, z: p.z }, 0.012, 0, 0.2, 0.004)
    const crown = smoothMin(
        smoothMin(
            sphere(p, { x, y, z: 0.24 }, 0.075),
            sphere(p, { x: x + 0.045, y: y - 0.02, z: 0.2 }, 0.058),
            0.03
        ),
        sphere(p, { x: x - 0.04, y: y + 0.015, z: 0.19 }, 0.055),
        0.03
    )
    const leafy = crown - 0.014 * (foliage(p.x * 40, p.y * 40, p.z * 40) - 0.5)
    return nearer(hit(trunk, M.bark), hit(leafy, M.leaf))
}

const W = (o: Omit<Opening, 'z0' | 'z1' | 'half'>, half = 0.025): Opening => ({
    ...o,
    z0: 0.045,
    z1: 0.105,
    half
})
const UP = (o: Omit<Opening, 'z0' | 'z1' | 'half'>, half = 0.025): Opening => ({
    ...o,
    z0: 0.155,
    z1: 0.215,
    half
})
const DOOR = (facing: Opening['facing'], at: number): Opening => ({
    facing,
    at,
    z0: 0,
    z1: 0.11,
    half: 0.023,
    door: true
})

export const HOUSE_STYLES = 3

function houseField(style: number, settled: boolean): Field {
    const extras = (p: Vec): Hit => {
        if (!settled) return hit(Infinity, M.leaf)
        const treeX = style === 1 ? 0.27 : -0.27
        return nearer(hit(hedge(p), M.leaf), tree(p, treeX, 0.17))
    }
    switch (style) {
        case 0: {
            // Long side to the street, the ridge across, a porch before the door.
            const plan: HousePlan = {
                x0: -0.2,
                x1: 0.2,
                y0: -0.12,
                y1: 0.15,
                eaves: 0.25,
                ridge: 0.35,
                alongY: false,
                openings: [
                    W({ facing: 'front', at: -0.12 }),
                    W({ facing: 'front', at: 0.12 }),
                    UP({ facing: 'front', at: -0.12 }),
                    UP({ facing: 'front', at: 0 }),
                    UP({ facing: 'front', at: 0.12 }),
                    DOOR('front', 0),
                    UP({ facing: 'left', at: 0.01 }),
                    UP({ facing: 'right', at: 0.01 }),
                    W({ facing: 'left', at: 0.01 }),
                    W({ facing: 'right', at: 0.01 }),
                    W({ facing: 'back', at: -0.08 }),
                    W({ facing: 'back', at: 0.08 })
                ]
            }
            return (p) =>
                nearer(
                    nearer(
                        nearer(houseBody(p, plan), chimney(p, 0.11, 0.06, 0.26, 0.42)),
                        nearer(
                            porch(p, -0.07, 0.07, -0.12, 0.06, 0.125),
                            hit(block(p, -0.028, 0.028, -0.37, -0.2, 0, 0.003, 0.001), M.path)
                        )
                    ),
                    nearer(
                        hit(
                            Math.min(
                                bush(p, { x: -0.115, y: -0.155, z: 0.018 }, 0.032),
                                bush(p, { x: 0.115, y: -0.155, z: 0.018 }, 0.032)
                            ),
                            M.leaf
                        ),
                        extras(p)
                    )
                )
        }
        case 1: {
            // Gable end to the street, deeper than wide.
            const plan: HousePlan = {
                x0: -0.15,
                x1: 0.15,
                y0: -0.16,
                y1: 0.17,
                eaves: 0.25,
                ridge: 0.37,
                alongY: true,
                openings: [
                    W({ facing: 'front', at: -0.08 }),
                    W({ facing: 'front', at: 0.08 }),
                    UP({ facing: 'front', at: -0.06 }),
                    UP({ facing: 'front', at: 0.06 }),
                    { facing: 'front', at: 0, z0: 0.27, z1: 0.31, half: 0.018 },
                    UP({ facing: 'left', at: 0 }),
                    UP({ facing: 'right', at: 0 }),
                    W({ facing: 'left', at: -0.07 }),
                    W({ facing: 'left', at: 0.08 }),
                    W({ facing: 'right', at: -0.07 }),
                    DOOR('right', 0.08)
                ]
            }
            return (p) =>
                nearer(
                    nearer(
                        nearer(houseBody(p, plan), chimney(p, -0.075, 0.09, 0.26, 0.43)),
                        hit(block(p, 0.15, 0.205, 0.045, 0.115, 0, 0.018, 0.002), M.deck)
                    ),
                    nearer(
                        hit(block(p, 0.185, 0.22, -0.37, 0.06, 0, 0.003, 0.001), M.path),
                        nearer(
                            hit(bush(p, { x: -0.06, y: -0.2, z: 0.02 }, 0.036), M.leaf),
                            extras(p)
                        )
                    )
                )
        }
        default: {
            // A cross-gabled house: a wing comes forward on the left.
            const main: HousePlan = {
                x0: -0.2,
                x1: 0.19,
                y0: -0.06,
                y1: 0.16,
                eaves: 0.25,
                ridge: 0.34,
                alongY: false,
                openings: [
                    W({ facing: 'front', at: 0.12 }),
                    UP({ facing: 'front', at: 0.12 }),
                    UP({ facing: 'front', at: 0.02 }),
                    DOOR('front', 0.035),
                    W({ facing: 'right', at: 0.05 }),
                    W({ facing: 'back', at: 0.0 })
                ]
            }
            const wing: HousePlan = {
                x0: -0.2,
                x1: -0.05,
                y0: -0.19,
                y1: -0.05,
                eaves: 0.25,
                ridge: 0.33,
                alongY: true,
                openings: [
                    W({ facing: 'front', at: -0.125 }, 0.034),
                    UP({ facing: 'front', at: -0.125 }),
                    { facing: 'front', at: -0.125, z0: 0.27, z1: 0.3, half: 0.014 },
                    W({ facing: 'left', at: -0.12 })
                ]
            }
            return (p) =>
                nearer(
                    nearer(
                        nearer(houseBody(p, main), houseBody(p, wing)),
                        chimney(p, 0.11, 0.08, 0.26, 0.41)
                    ),
                    nearer(
                        hit(block(p, 0.008, 0.062, -0.37, -0.06, 0, 0.003, 0.001), M.path),
                        nearer(
                            hit(bush(p, { x: 0.12, y: -0.09, z: 0.02 }, 0.034), M.leaf),
                            extras(p)
                        )
                    )
                )
        }
    }
}

const grain = fractal3(noise3(73), 3)

// Clapboard on the walls, shingles in staggered courses on the roofs, brick on the chimney,
// planks on the porch, and leaves shaded through.
function houseTexture(trim: Rgb): Texture {
    return (material, p, n) => {
        switch (material) {
            case M.wall: {
                if (Math.abs(n.z) > 0.5) return undefined
                const f = (p.z / 0.0135) % 1
                return { shade: 0.78 + 0.22 * smoothstep(0, 0.3, f) }
            }
            case M.roof: {
                // The slab's cut edges are the fascia boards, in trim.
                if (Math.abs(n.z) < 0.35) return { albedo: trim }
                const row = Math.floor(p.z / 0.0145)
                const across = (n.x * n.x > n.y * n.y ? p.y : p.x) / 0.03 + (row % 2) * 0.5
                const tab = Math.floor(across)
                const course = (p.z / 0.0145) % 1
                const seam = across - tab < 0.07 ? 0.82 : 1
                const jitter = 0.78 + 0.36 * random(31, row, tab)
                const weather = 0.9 + 0.2 * grain(p.x * 9, p.y * 9, p.z * 9)
                return {
                    shade: seam * (0.62 + 0.38 * smoothstep(0, 0.4, course)) * jitter * weather
                }
            }
            case M.brick: {
                const row = Math.floor(p.z / 0.011)
                const mortar = (p.z / 0.011) % 1 < 0.16
                return {
                    shade: mortar
                        ? 1.25
                        : 0.85 + 0.25 * random(5, row, Math.floor((p.x + p.y) / 0.02))
                }
            }
            case M.deck: {
                const plank = (p.x / 0.016) % 1
                return {
                    shade: plank < 0.1 ? 0.75 : 0.95 + 0.1 * grain(p.x * 80, p.y * 8, p.z * 80)
                }
            }
            case M.leaf:
                return leafDetail(p, n)
            case M.path: {
                const slab = (Math.abs(p.y) / 0.045) % 1 < 0.06 ? 0.85 : 1
                return { shade: slab * (0.95 + 0.1 * grain(p.x * 90, p.y * 90, 0)) }
            }
            default:
                return undefined
        }
    }
}

export function leafDetail(p: Vec, n: Vec): { normal: Vec; albedo: Rgb; shade: number } {
    const k = 70
    const dx = foliage(p.x * k + 3.1, p.y * k, p.z * k) - 0.5
    const dy = foliage(p.x * k, p.y * k + 7.7, p.z * k) - 0.5
    const dz = foliage(p.x * k, p.y * k, p.z * k + 5.3) - 0.5
    const normal = normalize({ x: n.x + dx * 1.4, y: n.y + dy * 1.4, z: n.z + dz * 1.4 })
    const tone = foliage(p.x * 25, p.y * 25, p.z * 25)
    const albedo = mix(linear('#2c4f22'), linear('#7fa64c'), clamp(0.2 + tone * 1.1))
    return { normal, albedo, shade: 0.7 + 0.3 * clamp(tone * 1.5) }
}

export function drawHouse(
    color: HouseColor,
    style: number,
    settled: boolean,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const top = 0.46
    const reach = settled ? 0.4 : 0.37
    return renderSdf({
        field: houseField(style, settled),
        materials: materials(color),
        texture: houseTexture(linear(PALETTES[color].trim)),
        projection,
        region: lookRegion(projection, DAYLIGHT, reach, top),
        pixels,
        top,
        reach,
        lighting: DAYLIGHT,
        supersample
    })
}
