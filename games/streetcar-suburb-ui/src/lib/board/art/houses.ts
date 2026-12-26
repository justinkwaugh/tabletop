// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The town's single-family houses, in simple masses: walls in the house's colour, a pitched roof
// in a deeper tone of it with a chimney through it, a door and two windows, in one shape for each
// colour. A house is built once it is settled, next to a building (until then its lot has a sign:
// `signs.ts`), in a garden of deep lawn with a dark hedge right round it, open only at the gate,
// and a paved path from the gate to the door. Its timber frame, and the house without its garden,
// are drawn too, as it stands while it is built.
import { HouseColor } from '@tabletop/streetcar-suburb'
import {
    fractal3,
    linear,
    linearChannel,
    noise3,
    type Raster,
    type Rgb,
    type Vec
} from './noise.js'
import {
    block,
    gableEnd,
    gableRoof,
    hit,
    lookRegion,
    nearer,
    renderSdf,
    type Field,
    type Hit,
    type Material,
    type Projection,
    type Texture
} from './sdf.js'
import { TOWN_LIGHT } from './townLight.js'
import type { HousePart } from '../looks.js'
import { HEDGE_AT, HEDGE_HEIGHT, TOWN_SCALE } from '../townSizes.js'

const M = {
    wall: 0,
    roof: 1,
    pane: 2,
    hedge: 3,
    garden: 4,
    paving: 5,
    joint: 6,
    timber: 7,
    slab: 8
} as const

export const soft = (hex: string, rest: Partial<Material> = {}): Material => ({
    albedo: linear(hex),
    specular: 0.03,
    shininess: 16,
    sheen: 0.02,
    reflect: 0.02,
    ...rest
})

export const PANE: Material = {
    albedo: linear('#3a4856'),
    specular: 0.3,
    shininess: 40,
    sheen: 0.04,
    reflect: 0.35,
    mirror: 0.25
}
export const HEDGE = soft('#1f4d1c')
const GARDEN = soft('#4a8a2a')
const PAVING = '#d8d0bc'
const JOINT = soft('#7f7869')
const TIMBER = soft('#dba964')
const SLAB_CONCRETE = soft('#cdc7bb')

const PALETTES: Record<HouseColor, { wall: string; roof: string }> = {
    [HouseColor.Blue]: { wall: '#4a87d8', roof: '#22549a' },
    [HouseColor.Yellow]: { wall: '#f5c533', roof: '#c27f17' },
    [HouseColor.Black]: { wall: '#33353b', roof: '#18191c' },
    [HouseColor.White]: { wall: '#faf8f2', roof: '#959ca6' }
}

type Mass = {
    x0: number
    x1: number
    y0: number
    y1: number
    eaves: number
    ridge: number
    alongY: boolean
}

const EDGE = 0.008
const OVERHANG = 0.016
const SLAB = 0.02

function mass(p: Vec, m: Mass): Hit {
    const walls = Math.min(
        block(p, m.x0, m.x1, m.y0, m.y1, 0, m.eaves, EDGE),
        gableEnd(p, m.x0, m.x1, m.y0, m.y1, m.eaves - 0.002, m.ridge, m.alongY)
    )
    const run = m.alongY ? (m.x1 - m.x0) / 2 : (m.y1 - m.y0) / 2
    const slope = (m.ridge - m.eaves) / run
    const roof =
        gableRoof(
            p,
            m.x0 - OVERHANG,
            m.x1 + OVERHANG,
            m.y0 - OVERHANG,
            m.y1 + OVERHANG,
            m.eaves - OVERHANG * slope + SLAB * 0.9,
            m.ridge + SLAB * 0.9,
            SLAB,
            m.alongY
        ) - 0.003
    return nearer(hit(walls, M.wall), hit(roof, M.roof))
}

// A chimney through the roof at (x, y), in the walls' colour, so a house reads as one even from above.
function chimney(p: Vec, x: number, y: number): Hit {
    return hit(block(p, x - 0.024, x + 0.024, y - 0.024, y + 0.024, 0.15, 0.38, EDGE), M.wall)
}

// A pane let a little into the front wall at y0: its centre across, and its foot and head.
type Pane = { at: number; z0: number; z1: number; half: number }

function panes(p: Vec, y0: number, list: readonly Pane[], body: Hit): Hit {
    let result = body
    for (const pane of list) {
        const into = p.y - y0
        const cut = Math.max(
            Math.abs(p.x - pane.at) - pane.half,
            Math.abs(p.z - (pane.z0 + pane.z1) / 2) - (pane.z1 - pane.z0) / 2,
            into - 0.008,
            -into - 0.02
        )
        if (-cut > result.distance) result = hit(-cut, M.pane)
    }
    return result
}

// The garden's edge: a hexagon, points up as the lot is, `apothem` from its centre to its flats.
function gardenEdge(p: Vec, apothem: number): number {
    let edge = -Infinity
    for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3
        edge = Math.max(edge, p.x * Math.cos(a) + p.y * Math.sin(a) - apothem)
    }
    return edge
}

// Right round the lot's edge, open only at the gate in front.
function hedge(p: Vec): number {
    const across = Math.abs(gardenEdge(p, HEDGE_AT))
    const tube = Math.hypot(Math.max(across - 0.014, 0), Math.max(p.z - HEDGE_HEIGHT, 0)) - 0.022
    const gate = 0.055 - Math.abs(p.x)
    return Math.max(tube, -p.z, p.y < 0 ? gate : -Infinity)
}

// The front door, on the house's own scale: its centre across and the front wall's line.
type Door = { x: number; y: number }

// A paved path from the gate, square across the hedge's opening, to the door: square slabs, a
// little proud of a darker bed that shows between them and round their edge as the joins. A door
// off the middle is reached by a soft S, so the path leaves the gate and meets the door head on.
const PATH = { half: 0.032, slab: 0.046, joint: 0.0035, rim: 0.005 }
// The S takes the middle of the way; the path runs straight before and after it.
const BEND = { from: 0.2, to: 0.8 }

function pathway(door: Door): (p: Vec) => Hit {
    const start = -HEDGE_AT / Math.cos(Math.PI / 6)
    const end = door.y * HOUSE_SCALE
    const shift = door.x * HOUSE_SCALE
    const span = (BEND.to - BEND.from) * (end - start)
    // The centre line's x and slope at y.
    const centre = (y: number) => {
        const u = Math.min(
            1,
            Math.max(0, ((y - start) / (end - start) - BEND.from) / (BEND.to - BEND.from))
        )
        return { x: shift * u * u * (3 - 2 * u), slope: (shift * 6 * u * (1 - u)) / span }
    }
    // The distance along the centre line from the gate, at even steps of y.
    const STEPS = 64
    const step = (end - start) / STEPS
    const run = [0]
    for (let k = 0; k < STEPS; k++) {
        run.push(run[k] + step * Math.hypot(1, centre(start + (k + 0.5) * step).slope))
    }
    const length = run[STEPS]
    const runAt = (y: number) => {
        const k = (y - start) / step
        if (k <= 0) return k * step
        if (k >= STEPS) return length + (k - STEPS) * step
        const whole = Math.floor(k)
        return run[whole] + (run[whole + 1] - run[whole]) * (k - whole)
    }
    return (p) => {
        const { x, slope } = centre(p.y)
        const stretch = Math.hypot(1, slope)
        const across = Math.abs(p.x - x) / stretch
        const along = runAt(p.y) + ((p.x - x) * slope) / stretch
        const inside = Math.max(-along, along - length)
        const bed = Math.max(across - PATH.half, inside, p.z - 0.005, -p.z - 0.01)
        const local = along - PATH.slab * (Math.floor(along / PATH.slab) + 0.5)
        const slabs = Math.max(
            across - (PATH.half - PATH.rim),
            Math.abs(local) - (PATH.slab / 2 - PATH.joint),
            inside,
            p.z - 0.009,
            -p.z - 0.01
        )
        return nearer(hit(bed, M.joint), hit(slabs, M.paving))
    }
}

// The garden's lawn, deeper than the lot's but lighter than the hedge, laid inside the hedge.
function garden(p: Vec): number {
    return Math.max(gardenEdge(p, HEDGE_AT - 0.01), p.z - 0.004, -p.z - 0.01)
}

const WINDOWS = (at: readonly number[], z0 = 0.07, z1 = 0.14): Pane[] =>
    at.map((x) => ({ at: x, z0, z1, half: 0.028 }))
const DOOR = (at: number): Pane => ({ at, z0: 0, z1: 0.13, half: 0.026 })

// The houses fill much of their lots, as the discs do, the hedge keeping to the lot's edge, but
// stand low, so the lines in the streets behind them show over their roofs.
const HOUSE_SCALE = 1.12
const HOUSE_HEIGHT = 0.86

// A field drawn `by` times its size.
export function grown(field: Field, by: number): Field {
    return (p) => {
        const own = field({ x: p.x / by, y: p.y / by, z: p.z / by })
        return hit(own.distance * by, own.material)
    }
}

function houseField(color: HouseColor, part: HousePart): Field {
    const { door, field: house, frame } = SHAPES[color]()
    const body = part === 'frame' ? frame : house
    const settled = part === 'settled'
    const path = pathway(door)
    const yard = (p: Vec): Hit =>
        settled
            ? nearer(nearer(hit(hedge(p), M.hedge), hit(garden(p), M.garden)), path(p))
            : hit(Infinity, M.hedge)
    return (p) => {
        const s = HOUSE_SCALE
        const own = body({ x: p.x / s, y: p.y / s, z: p.z / HOUSE_HEIGHT })
        // Squashed, a distance holds only at the smaller scale.
        return nearer(hit(own.distance * Math.min(s, HOUSE_HEIGHT), own.material), yard(p))
    }
}

// How far a point lies outside the solid a house's walls and roof enclose.
function enclosed(p: Vec, m: Mass): number {
    return Math.min(
        block(p, m.x0, m.x1, m.y0, m.y1, 0, m.eaves),
        gableEnd(p, m.x0, m.x1, m.y0, m.y1, m.eaves - 0.002, m.ridge, m.alongY)
    )
}

// A house's timber frame on its concrete slab: what of the house's outer skin lies on a stud, a
// corner post, a plate at the foot or the eaves, a rafter or the ridge.
const TIMBERS = { pitch: 0.095, half: 0.0125, deep: 0.024 }
function framing(p: Vec, m: Mass, solid: number): Hit {
    // Evenly spaced across the walls, none nearer than half a space to the wall at either end.
    const spaced = (at: number, from: number, to: number) => {
        const count = Math.round((to - from) / TIMBERS.pitch)
        const pitch = (to - from) / count
        const u = (at - from) / pitch - 0.5
        return Math.abs(u - Math.round(u)) * pitch - TIMBERS.half
    }
    const level = (z: number) => Math.abs(p.z - z) - TIMBERS.half
    const across = spaced(p.x, m.x0, m.x1)
    const along = spaced(p.y, m.y0, m.y1)
    const corner =
        Math.max(
            Math.min(Math.abs(p.x - m.x0), Math.abs(p.x - m.x1)),
            Math.min(Math.abs(p.y - m.y0), Math.abs(p.y - m.y1))
        ) - TIMBERS.deep
    const timbers =
        p.z > m.eaves
            ? Math.min(m.alongY ? along : across, level(m.eaves), level(m.ridge - TIMBERS.half))
            : Math.min(across, along, corner, level(0.02), level(m.eaves))
    const skin = Math.max(solid, -solid - TIMBERS.deep)
    const slab = block(p, m.x0 - 0.02, m.x1 + 0.02, m.y0 - 0.02, m.y1 + 0.02, 0, 0.016, 0.003)
    return nearer(hit(Math.max(skin, timbers), M.timber), hit(slab, M.slab))
}

type Hipped = { x0: number; x1: number; y0: number; y1: number; eaves: number; slope: number }

// Walls under a roof that slopes down to the eaves on all four sides.
function hipped(p: Vec, m: Hipped): Hit {
    const walls = block(p, m.x0, m.x1, m.y0, m.y1, 0, m.eaves, EDGE)
    const halfX = (m.x1 - m.x0) / 2 + OVERHANG
    const halfY = (m.y1 - m.y0) / 2 + OVERHANG
    const base = m.eaves - OVERHANG * m.slope + SLAB * 0.9
    const length = Math.hypot(1, m.slope)
    const rise = p.z - base
    const fromX = (rise - (halfX - Math.abs(p.x - (m.x0 + m.x1) / 2)) * m.slope) / length
    const fromY = (rise - (halfY - Math.abs(p.y - (m.y0 + m.y1) / 2)) * m.slope) / length
    const upper = Math.max(fromX, fromY)
    const roof = Math.max(upper, -upper - SLAB, base - SLAB - p.z) - 0.003
    return nearer(hit(walls, M.wall), hit(roof, M.roof))
}

function hippedFrame(p: Vec, m: Hipped): Hit {
    const halfX = (m.x1 - m.x0) / 2
    const halfY = (m.y1 - m.y0) / 2
    const length = Math.hypot(1, m.slope)
    const rise = p.z - m.eaves
    const fromX = (rise - (halfX - Math.abs(p.x - (m.x0 + m.x1) / 2)) * m.slope) / length
    const fromY = (rise - (halfY - Math.abs(p.y - (m.y0 + m.y1) / 2)) * m.slope) / length
    const solid = Math.min(
        block(p, m.x0, m.x1, m.y0, m.y1, 0, m.eaves),
        Math.max(fromX, fromY, m.eaves - 0.002 - p.z)
    )
    const ridge = m.eaves + halfY * m.slope
    return framing(p, { ...m, ridge, alongY: false }, solid)
}

// Each colour's houses keep one shape: black with its long side to the street, blue with its gable
// end to the street, yellow with a wing forward, white under a hipped roof.
const SHAPES: Record<HouseColor, () => { door: Door; field: Field; frame: Field }> = {
    [HouseColor.Black]: () => {
        const body: Mass = {
            x0: -0.19,
            x1: 0.19,
            y0: -0.13,
            y1: 0.13,
            eaves: 0.2,
            ridge: 0.32,
            alongY: false
        }
        const front = [...WINDOWS([-0.11, 0.11]), DOOR(0)]
        return {
            door: { x: 0, y: body.y0 },
            field: (p) => nearer(panes(p, body.y0, front, mass(p, body)), chimney(p, 0.1, 0.05)),
            frame: (p) => framing(p, body, enclosed(p, body))
        }
    },
    [HouseColor.Blue]: () => {
        const body: Mass = {
            x0: -0.14,
            x1: 0.14,
            y0: -0.17,
            y1: 0.16,
            eaves: 0.2,
            ridge: 0.34,
            alongY: true
        }
        const front = [...WINDOWS([-0.07]), DOOR(0.07), ...WINDOWS([0], 0.235, 0.28)]
        return {
            door: { x: 0.07, y: body.y0 },
            field: (p) => nearer(panes(p, body.y0, front, mass(p, body)), chimney(p, 0.05, 0.08)),
            frame: (p) => framing(p, body, enclosed(p, body))
        }
    },
    [HouseColor.Yellow]: () => {
        const main: Mass = {
            x0: -0.19,
            x1: 0.18,
            y0: -0.07,
            y1: 0.15,
            eaves: 0.2,
            ridge: 0.31,
            alongY: false
        }
        const wing: Mass = {
            x0: -0.19,
            x1: -0.05,
            y0: -0.18,
            y1: -0.06,
            eaves: 0.2,
            ridge: 0.3,
            alongY: true
        }
        const mainFront = [...WINDOWS([0.11]), DOOR(0.03)]
        const wingFront = WINDOWS([-0.12])
        return {
            door: { x: 0.03, y: main.y0 },
            field: (p) =>
                nearer(
                    nearer(
                        panes(p, main.y0, mainFront, mass(p, main)),
                        panes(p, wing.y0, wingFront, mass(p, wing))
                    ),
                    chimney(p, 0.1, 0.06)
                ),
            frame: (p) =>
                nearer(framing(p, main, enclosed(p, main)), framing(p, wing, enclosed(p, wing)))
        }
    },
    [HouseColor.White]: () => {
        const body: Hipped = { x0: -0.18, x1: 0.18, y0: -0.15, y1: 0.15, eaves: 0.2, slope: 0.85 }
        const front = [...WINDOWS([-0.1, 0.1]), DOOR(0)]
        return {
            door: { x: 0, y: body.y0 },
            field: (p) => nearer(panes(p, body.y0, front, hipped(p, body)), chimney(p, 0.08, 0.04)),
            frame: (p) => hippedFrame(p, body)
        }
    }
}

// Every surface faintly mottled, as painted plaster is; the roofs in broad courses.
const mottle = fractal3(noise3(73), 3)

export function softTexture(roof: number): Texture {
    return (material, p, n) => {
        const tone = 0.95 + 0.1 * mottle(p.x * 14, p.y * 14, p.z * 14)
        if (material === roof && n.z > 0.3) {
            const course = (p.z / 0.03) % 1
            return { shade: tone * (0.9 + 0.1 * Math.min(1, course * 5)) }
        }
        return { shade: tone }
    }
}

// The path's slabs are washed in the house's colour, mixed as paint is, before the light.
const WASH = 0.65
const mixed = (a: string, b: string, t: number): Rgb => {
    const channels = (hex: string) =>
        [16, 8, 0].map((shift) => ((Number.parseInt(hex.slice(1), 16) >> shift) & 255) / 255)
    const [from, to] = [channels(a), channels(b)]
    const at = (c: number) => linearChannel(from[c] * (1 - t) + to[c] * t)
    return [at(0), at(1), at(2)]
}

function materials(color: HouseColor): Material[] {
    const palette = PALETTES[color]
    const paving: Material = { ...soft(PAVING), albedo: mixed(PAVING, palette.wall, WASH) }
    return [
        soft(palette.wall),
        soft(palette.roof),
        PANE,
        HEDGE,
        GARDEN,
        paving,
        JOINT,
        TIMBER,
        SLAB_CONCRETE
    ]
}

export function drawHouse(
    color: HouseColor,
    part: HousePart,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const top = 0.38 * HOUSE_HEIGHT * TOWN_SCALE
    // A garden reaches to the outside of its hedge at the lot's corners.
    const reach =
        (part === 'settled' ? HEDGE_AT / Math.cos(Math.PI / 6) + 0.04 : 0.27 * HOUSE_SCALE) *
        TOWN_SCALE
    return renderSdf({
        field: grown(houseField(color, part), TOWN_SCALE),
        materials: materials(color),
        texture: softTexture(M.roof),
        projection,
        region: lookRegion(projection, TOWN_LIGHT, reach, top),
        pixels,
        top,
        reach,
        lighting: TOWN_LIGHT,
        supersample,
        layer: part === 'settled' ? undefined : part === 'shadow' ? 'shadow' : 'piece'
    })
}
