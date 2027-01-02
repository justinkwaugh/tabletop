// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The town's houses, as toys are: one bold shape for every colour, a gabled roof in the house's
// colour over paler walls of it, with a door and a chimney and nothing else, so a house reads as
// its colour first, then as a house, from in front and from above alike. A house is built once it
// is settled, next to a building (until then its lot has a sign: `signs.ts`). Its timber frame, and
// the house apart from its shadow, are drawn too, as it stands while it is built.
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
import type { HousePart } from '../looks.js'
import { HOUSE, TOWN_SCALE } from '../townSizes.js'

const M = { wall: 0, roof: 1, door: 2, timber: 3, slab: 4 } as const

export const soft = (hex: string): Material => ({
    albedo: linear(hex),
    specular: 0.03,
    shininess: 16,
    sheen: 0.02,
    reflect: 0.02
})

// The colour itself, which roofs, towers and signs are painted, and the paler tone of it (deeper on
// white) that sets a house's walls and a tower's copings off from it.
export const TOWN_PAINTS: Record<HouseColor, { main: string; second: string }> = {
    [HouseColor.Blue]: { main: '#2b66bf', second: '#6ea2e6' },
    [HouseColor.Yellow]: { main: '#f0b91c', second: '#fbdf7c' },
    [HouseColor.Black]: { main: '#212226', second: '#585b63' },
    [HouseColor.White]: { main: '#fbf9f3', second: '#d9d6cc' }
}
const DOORS: Record<HouseColor, string> = {
    [HouseColor.Blue]: '#1f4c93',
    [HouseColor.Yellow]: '#b98218',
    [HouseColor.Black]: '#24262b',
    [HouseColor.White]: '#8793a3'
}
const TIMBER = soft('#dba964')
const SLAB_CONCRETE = soft('#cdc7bb')

type Mass = { x0: number; x1: number; y0: number; y1: number; eaves: number; ridge: number }

// Square to the street, its gable end to the front.
const BODY: Mass = {
    x0: -HOUSE.halfWidth,
    x1: HOUSE.halfWidth,
    y0: -HOUSE.halfDepth,
    y1: HOUSE.halfDepth,
    eaves: HOUSE.eaves,
    ridge: HOUSE.ridge
}
const EDGE = 0.008
const OVERHANG = 0.026
const ROOF = 0.034
const DOOR = { half: 0.035, head: 0.115, deep: 0.008 }
const HOUSE_TOP = 0.37

// A field drawn `by` times its size.
export function grown(field: Field, by: number): Field {
    return (p) => {
        const own = field({ x: p.x / by, y: p.y / by, z: p.z / by })
        return hit(own.distance * by, own.material)
    }
}

// How far a point lies outside the solid the house's walls and roof enclose.
function enclosed(p: Vec, m: Mass, edge = 0): number {
    return Math.min(
        block(p, m.x0, m.x1, m.y0, m.y1, 0, m.eaves, edge),
        gableEnd(p, m.x0, m.x1, m.y0, m.y1, m.eaves - 0.002, m.ridge, true)
    )
}

// The front door, let into the walls.
function doored(p: Vec, walls: Hit): Hit {
    const into = p.y - BODY.y0
    const door = Math.max(
        Math.abs(p.x) - DOOR.half,
        p.z - DOOR.head,
        into - DOOR.deep,
        -into - 0.02
    )
    return -door > walls.distance ? hit(-door, M.door) : walls
}

// The roof, and through it a chimney in the walls' tone, so a house reads as one even from above.
function roofing(p: Vec): Hit {
    const m = BODY
    const slope = (m.ridge - m.eaves) / m.x1
    const roof =
        gableRoof(
            p,
            m.x0 - OVERHANG,
            m.x1 + OVERHANG,
            m.y0 - OVERHANG,
            m.y1 + OVERHANG,
            m.eaves - OVERHANG * slope + ROOF * 0.9,
            m.ridge + ROOF * 0.9,
            ROOF,
            true
        ) - 0.006
    const chimney = block(p, 0.07, 0.118, 0.025, 0.073, 0.13, 0.34, EDGE)
    return nearer(hit(roof, M.roof), hit(chimney, M.wall))
}

const house = (p: Vec) => nearer(doored(p, hit(enclosed(p, BODY, EDGE), M.wall)), roofing(p))

// The house's timber frame on its concrete slab: what of the house's outer skin lies on a stud, a
// corner post, a plate at the foot or the eaves, a rafter or the ridge.
const TIMBERS = { pitch: 0.095, half: 0.0125, deep: 0.024 }
function timbers(p: Vec, m: Mass): number {
    const solid = enclosed(p, m)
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
    const laid =
        p.z > m.eaves
            ? Math.min(along, level(m.eaves), level(m.ridge - TIMBERS.half))
            : Math.min(across, along, corner, level(0.02), level(m.eaves))
    const skin = Math.max(solid, -solid - TIMBERS.deep)
    return Math.max(skin, laid)
}

function footing(p: Vec, m: Mass): Hit {
    return hit(
        block(p, m.x0 - 0.02, m.x1 + 0.02, m.y0 - 0.02, m.y1 + 0.02, 0, 0.016, 0.003),
        M.slab
    )
}
const framed = (p: Vec) => nearer(hit(timbers(p, BODY), M.timber), footing(p, BODY))

// The house walled in and not yet roofed: its rafters still show between the two gables.
const GABLE = 0.022
function walled(p: Vec): Hit {
    const m = BODY
    const solid = enclosed(p, m, EDGE)
    const attic = Math.max(m.eaves - 0.012 - p.z, m.y0 + GABLE - p.y, p.y - m.y1 + GABLE)
    const walls = doored(p, hit(Math.max(solid, -attic), M.wall))
    const rafters = hit(Math.max(timbers(p, m), attic), M.timber)
    return nearer(nearer(walls, footing(p, m)), rafters)
}

const FIELDS: Record<HousePart, Field> = {
    settled: house,
    bare: house,
    shadow: house,
    frame: framed,
    walls: walled,
    roof: roofing
}

// Every surface faintly mottled, as painted wood is.
const mottle = fractal3(noise3(73), 3)

export const softTexture: Texture = (_, p) => ({
    shade: 0.96 + 0.08 * mottle(p.x * 14, p.y * 14, p.z * 14)
})

export function drawHouse(
    color: HouseColor,
    part: HousePart,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const paint = TOWN_PAINTS[color]
    const top = HOUSE_TOP * TOWN_SCALE
    const reach = 0.3 * TOWN_SCALE
    return renderSdf({
        field: grown(FIELDS[part], TOWN_SCALE),
        materials: [
            soft(paint.second),
            soft(paint.main),
            soft(DOORS[color]),
            TIMBER,
            SLAB_CONCRETE
        ],
        texture: softTexture,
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
