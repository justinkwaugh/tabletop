// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The town's single-family houses, in simple masses: walls in the house's colour, a pitched roof
// in a deeper tone of it with a chimney through it, a door and two windows, in one shape for each
// colour. A settled house, next to a building, stands in a garden of deeper lawn with a dark hedge right round it, open only at the gate, so the houses that
// may still be taken stand out as the bare ones.
import { HouseColor } from '@tabletop/streetcar-suburb'
import { fractal3, linear, noise3, type Raster, type Vec } from './noise.js'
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

const M = { wall: 0, roof: 1, pane: 2, hedge: 3, garden: 4 } as const

const soft = (hex: string, rest: Partial<Material> = {}): Material => ({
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
export const HEDGE = soft('#3d5f33')
const GARDEN = soft('#7a8a5c')

const PALETTES: Record<HouseColor, { wall: string; roof: string }> = {
    [HouseColor.Blue]: { wall: '#6c90bd', roof: '#3f5f88' },
    [HouseColor.Yellow]: { wall: '#e4c46c', roof: '#b38a3c' },
    [HouseColor.Black]: { wall: '#4a4c52', roof: '#2a2b2f' },
    [HouseColor.White]: { wall: '#ece8de', roof: '#a9a59c' }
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

const HEDGE_AT = 0.36

// Right round the lot's edge, open only at the gate in front.
function hedge(p: Vec): number {
    const across = Math.abs(gardenEdge(p, HEDGE_AT))
    const tube = Math.hypot(Math.max(across - 0.014, 0), Math.max(p.z - 0.045, 0)) - 0.022
    const gate = 0.055 - Math.abs(p.x)
    return Math.max(tube, -p.z, p.y < 0 ? gate : -Infinity)
}

// The garden's lawn, a shade deeper than the lot's, laid inside the hedge.
function garden(p: Vec): number {
    return Math.max(gardenEdge(p, HEDGE_AT - 0.01), p.z - 0.004, -p.z - 0.01)
}

const WINDOWS = (at: readonly number[], z0 = 0.07, z1 = 0.14): Pane[] =>
    at.map((x) => ({ at: x, z0, z1, half: 0.028 }))
const DOOR = (at: number): Pane => ({ at, z0: 0, z1: 0.13, half: 0.026 })

// The houses stand small on their lots, as the discs do, the hedge keeping to the lot's edge.
const HOUSE_SCALE = 0.86

function houseField(color: HouseColor, settled: boolean): Field {
    const yard = (p: Vec): Hit =>
        settled ? nearer(hit(hedge(p), M.hedge), hit(garden(p), M.garden)) : hit(Infinity, M.hedge)
    const body = SHAPES[color]()
    return (p) => {
        const s = HOUSE_SCALE
        const own = body({ x: p.x / s, y: p.y / s, z: p.z / s })
        return nearer(hit(own.distance * s, own.material), yard(p))
    }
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

// Each colour's houses keep one shape: black with its long side to the street, blue with its gable
// end to the street, yellow with a wing forward, white under a hipped roof.
const SHAPES: Record<HouseColor, () => Field> = {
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
        return (p) => nearer(panes(p, body.y0, front, mass(p, body)), chimney(p, 0.1, 0.05))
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
        return (p) => nearer(panes(p, body.y0, front, mass(p, body)), chimney(p, 0.05, 0.08))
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
        return (p) =>
            nearer(
                nearer(
                    panes(p, main.y0, mainFront, mass(p, main)),
                    panes(p, wing.y0, wingFront, mass(p, wing))
                ),
                chimney(p, 0.1, 0.06)
            )
    },
    [HouseColor.White]: () => {
        const body: Hipped = { x0: -0.18, x1: 0.18, y0: -0.15, y1: 0.15, eaves: 0.2, slope: 0.85 }
        const front = [...WINDOWS([-0.1, 0.1]), DOOR(0)]
        return (p) => nearer(panes(p, body.y0, front, hipped(p, body)), chimney(p, 0.08, 0.04))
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

function materials(color: HouseColor): Material[] {
    const palette = PALETTES[color]
    return [soft(palette.wall), soft(palette.roof), PANE, HEDGE, GARDEN]
}

export function drawHouse(
    color: HouseColor,
    settled: boolean,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const top = 0.38 * HOUSE_SCALE
    const reach = settled ? 0.44 : 0.27 * HOUSE_SCALE
    return renderSdf({
        field: houseField(color, settled),
        materials: materials(color),
        texture: softTexture(M.roof),
        projection,
        region: lookRegion(projection, TOWN_LIGHT, reach, top),
        pixels,
        top,
        reach,
        lighting: TOWN_LIGHT,
        supersample
    })
}
