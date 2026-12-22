// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The town's single-family houses, in simple masses: walls in the house's colour, a gabled roof in
// a deeper tone of it, a door and two windows. A settled house, next to a building, has a low hedge
// round the back of its lot.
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

const M = { wall: 0, roof: 1, pane: 2, hedge: 3 } as const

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
export const HEDGE = soft('#6f8f55')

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

// Round the back and sides of the lot, open to the street in front.
function hedge(p: Vec): number {
    let hexagon = -Infinity
    for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3
        hexagon = Math.max(hexagon, p.x * Math.cos(a) + p.y * Math.sin(a) - 0.33)
    }
    const across = Math.abs(hexagon)
    const tube = Math.hypot(Math.max(across - 0.012, 0), Math.max(p.z - 0.03, 0)) - 0.018
    return Math.max(tube, -0.06 - p.y, -p.z)
}

const WINDOWS = (at: readonly number[], z0 = 0.07, z1 = 0.14): Pane[] =>
    at.map((x) => ({ at: x, z0, z1, half: 0.028 }))
const DOOR = (at: number): Pane => ({ at, z0: 0, z1: 0.13, half: 0.026 })

export const HOUSE_STYLES = 3

// The houses are modelled small; this fills their lots, the hedge keeping to the lot's edge.
const HOUSE_SCALE = 1.18

function houseField(style: number, settled: boolean): Field {
    const yard = (p: Vec): Hit => (settled ? hit(hedge(p), M.hedge) : hit(Infinity, M.hedge))
    const body = bodyField(style)
    return (p) => {
        const s = HOUSE_SCALE
        const own = body({ x: p.x / s, y: p.y / s, z: p.z / s })
        return nearer(hit(own.distance * s, own.material), yard(p))
    }
}

function bodyField(style: number): Field {
    const yard = (_: Vec): Hit => hit(Infinity, M.hedge)
    switch (style) {
        case 0: {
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
            return (p) => nearer(panes(p, body.y0, front, mass(p, body)), yard(p))
        }
        case 1: {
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
            return (p) => nearer(panes(p, body.y0, front, mass(p, body)), yard(p))
        }
        default: {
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
                    yard(p)
                )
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

function materials(color: HouseColor): Material[] {
    const palette = PALETTES[color]
    return [soft(palette.wall), soft(palette.roof), PANE, HEDGE]
}

export function drawHouse(
    color: HouseColor,
    style: number,
    settled: boolean,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const top = 0.38 * HOUSE_SCALE
    const reach = settled ? 0.37 : 0.27 * HOUSE_SCALE
    return renderSdf({
        field: houseField(style, settled),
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
