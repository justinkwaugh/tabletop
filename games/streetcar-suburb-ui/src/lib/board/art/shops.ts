// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The town's buildings, as main-street shops in simple masses: a shop front on the ground floor,
// with a wide window, a door, a pale sign band and an awning, and a storey of flats for each cube
// above, with windows let into the wall and a pale band along the walls at each floor, so the
// storeys can be counted. They stand taller and fill more of their lots than the houses do. A false
// front rises over the flat roof at the street side, shaped for each colour: blue level with a
// cornice, yellow stepped, black with two corner piers, white curved.
import { HouseColor } from '@tabletop/streetcar-suburb'
import { clamp, linear, type Raster, type Vec } from './noise.js'
import {
    block,
    hit,
    lookRegion,
    nearer,
    renderSdf,
    type Field,
    type Hit,
    type Material,
    type Projection
} from './sdf.js'
import { PANE, softTexture } from './houses.js'
import { TOWN_LIGHT } from './townLight.js'

const S = { wall: 0, trim: 1, pane: 2, roof: 3, awning: 4, door: 5, plant: 6 } as const

const soft = (hex: string): Material => ({
    albedo: linear(hex),
    specular: 0.03,
    shininess: 16,
    sheen: 0.02,
    reflect: 0.02
})

const PLANT = soft('#a3a29d')

type Front = 'cornice' | 'stepped' | 'piers' | 'curved'

type Style = {
    front: Front
    wall: string
    trim: string
    roof: string
    awning: string
    door: string
    // Windows to a storey on the street front, and each one's half width and half height.
    windows: number
    half: number
    tall: number
}

const STYLES: Record<HouseColor, Style> = {
    [HouseColor.Blue]: {
        front: 'cornice',
        wall: '#5f86b8',
        trim: '#e3e6ea',
        roof: '#3f5f88',
        awning: '#34547d',
        door: '#34547d',
        windows: 3,
        half: 0.042,
        tall: 0.045
    },
    [HouseColor.Yellow]: {
        front: 'stepped',
        wall: '#e0bd62',
        trim: '#f4eddb',
        roof: '#b38a3c',
        awning: '#a5482f',
        door: '#7a5a2a',
        windows: 3,
        half: 0.03,
        tall: 0.05
    },
    [HouseColor.Black]: {
        front: 'piers',
        wall: '#46484e',
        trim: '#b9b5ac',
        roof: '#2e2f33',
        awning: '#8c2f2a',
        door: '#24252a',
        windows: 2,
        half: 0.032,
        tall: 0.058
    },
    [HouseColor.White]: {
        front: 'curved',
        wall: '#ebe7dd',
        trim: '#ffffff',
        roof: '#a9a59c',
        awning: '#2f6f5e',
        door: '#2f6f5e',
        windows: 2,
        half: 0.05,
        tall: 0.045
    }
}

// In space widths: the block's half width and half depth, the shop's height, each storey's, and how
// far the false front rises over the roof.
const HALF_W = 0.31
const HALF_D = 0.23
const SHOP = 0.31
const STOREY = 0.2
// The most any false front rises.
const RISE = 0.14
const RECESS = 0.014
// The roof's low parapet round the back and sides, and the false front's thickness.
const PARAPET = 0.022
const WALL = 0.022

export function buildingTop(height: number): number {
    return SHOP + (height - 1) * STOREY
}

// How far over the roof the false front rises at `x` across it (its own outline, a 2D distance
// in x and z from the roof line at z = 0; negative inside).
function frontOutline(front: Front, x: number, z: number): number {
    const across = Math.abs(x) - HALF_W
    switch (front) {
        case 'cornice':
            return Math.max(across, z - 0.09)
        case 'stepped':
            return Math.min(Math.max(across, z - 0.07), Math.max(Math.abs(x) - 0.12, z - 0.13))
        case 'piers':
            return Math.min(
                Math.max(across, z - 0.07),
                Math.max(across, -Math.abs(x) + HALF_W - 0.05, z - 0.12)
            )
        case 'curved': {
            // A circle's cap, from the corners at 0.06 to the middle at 0.14.
            const sag = 0.08
            const radius = (HALF_W * HALF_W + sag * sag) / (2 * sag)
            return Math.max(across, Math.hypot(x, z - (0.14 - radius)) - radius)
        }
    }
}

// A box over the given ranges, with sharp-but-softened corners.
const box = (p: Vec, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    block(p, x0, x1, y0, y1, z0, z1, 0.004)

function massOf(style: Style, height: number, p: Vec): Hit {
    const top = buildingTop(height)
    // The walls up to the roof, and the parapet round the roof's edge.
    let result = hit(box(p, -HALF_W, HALF_W, -HALF_D, HALF_D, 0, top - 0.02), S.wall)
    const parapet = Math.max(
        box(p, -HALF_W, HALF_W, -HALF_D, HALF_D, top - 0.01, top + PARAPET),
        -box(
            p,
            -HALF_W + 0.018,
            HALF_W - 0.018,
            -HALF_D + 0.018,
            HALF_D - 0.018,
            top - 0.05,
            top + 0.1
        )
    )
    result = nearer(result, hit(parapet, S.wall))
    // The roof, a shade down inside the parapet.
    result = nearer(
        result,
        hit(
            box(
                p,
                -HALF_W + 0.012,
                HALF_W - 0.012,
                -HALF_D + 0.012,
                HALF_D - 0.012,
                top - 0.02,
                top
            ),
            S.roof
        )
    )
    // A plant box on the roof, toward the back.
    const unit = box(p, 0.06, 0.16, 0.02, 0.1, top - 0.01, top + 0.045)
    result = nearer(result, hit(unit, S.plant))
    // A band standing a little out of the walls at each floor over the shop.
    for (let floor = 0; floor < height - 1; floor++) {
        const z = SHOP + floor * STOREY
        const band = box(
            p,
            -HALF_W - 0.007,
            HALF_W + 0.007,
            -HALF_D - 0.007,
            HALF_D + 0.007,
            z - 0.009,
            z + 0.009
        )
        result = nearer(result, hit(band, S.trim))
    }
    // The false front over the street, as thick as a wall, with a pale coping along its top.
    const fromFront = p.y + HALF_D
    const outline = frontOutline(style.front, p.x, p.z - top)
    const thick = Math.max(-fromFront, fromFront - WALL)
    const falseFront = Math.max(outline, thick, top - p.z)
    result = nearer(result, hit(falseFront, S.wall))
    const coping = Math.max(
        Math.abs(outline + 0.005) - 0.006,
        Math.max(-fromFront - 0.006, fromFront - WALL - 0.006),
        top + 0.005 - p.z
    )
    result = nearer(result, hit(coping, S.trim))
    if (style.front === 'cornice') {
        // A cornice standing out along the false front's top.
        const cornice = box(
            p,
            -HALF_W - 0.01,
            HALF_W + 0.01,
            -HALF_D - 0.014,
            -HALF_D + WALL,
            top + 0.076,
            top + 0.094
        )
        result = nearer(result, hit(cornice, S.trim))
    }
    return result
}

type Face = { into: number; across: number; width: number }

// The four walls, the street front first: how far in from each a point is, and how far across it.
function faces(p: Vec): Face[] {
    return [
        { into: p.y + HALF_D, across: p.x, width: HALF_W },
        { into: HALF_D - p.y, across: -p.x, width: HALF_W },
        { into: p.x + HALF_W, across: -p.y, width: HALF_D },
        { into: HALF_W - p.x, across: p.y, width: HALF_D }
    ]
}

// How far a point on a wall lies outside a row of `count` windows centred on `mid` (negative
// inside one).
function windowRow(
    across: number,
    z: number,
    width: number,
    count: number,
    half: number,
    tall: number,
    mid: number
): number {
    const span = width - 0.04
    const pitch = (2 * span) / count
    const k = clamp(Math.floor((across + span) / pitch), 0, count - 1)
    const centre = -span + (k + 0.5) * pitch
    return Math.max(Math.abs(across - centre) - half, Math.abs(z - mid) - tall)
}

// Carves a recess with the given outline into a wall, filling it with `material`.
function carve(result: Hit, outline: number, into: number, depth: number, material: number): Hit {
    const cut = Math.max(outline, into - depth, -into - 0.02)
    return -cut > result.distance ? hit(-cut, material) : result
}

// The shop front: a wide window, a door to one side, and the sign band over them.
const DOOR_AT = 0.2
const WINDOW_AT = -0.08
const SIGN = { z0: SHOP - 0.06, z1: SHOP - 0.02 }

function shopFront(p: Vec, face: Face, result: Hit): Hit {
    const x = face.across
    const window = Math.max(Math.abs(x - WINDOW_AT) - 0.19, Math.abs(p.z - 0.13) - 0.095)
    const door = Math.max(Math.abs(x - DOOR_AT) - 0.033, p.z - 0.21)
    result = carve(result, window, face.into, RECESS, S.pane)
    result = carve(result, door, face.into, RECESS, S.door)
    // The sign band, standing a little out from the wall.
    const sign = Math.max(
        Math.abs(x) - (HALF_W - 0.02),
        Math.abs(p.z - (SIGN.z0 + SIGN.z1) / 2) - (SIGN.z1 - SIGN.z0) / 2,
        -face.into - 0.008,
        face.into - 0.002
    )
    return nearer(result, hit(sign - 0.002, S.trim))
}

function awning(p: Vec): number {
    // Sloping out and down from under the sign band, over the window, not the door.
    const out = -(p.y + HALF_D)
    const surface = SIGN.z0 - 0.004 - clamp(out / 0.05) * 0.025
    return Math.max(
        Math.abs(p.z - surface) - 0.007,
        -out,
        out - 0.05,
        Math.abs(p.x - WINDOW_AT) - 0.195
    )
}

function buildingField(color: HouseColor, height: number): Field {
    const style = STYLES[color]
    const top = buildingTop(height)
    return (p) => {
        let result = massOf(style, height, p)
        if (p.z < top) {
            for (const [k, face] of faces(p).entries()) {
                if (face.into > RECESS + 0.02 || face.into < -0.03) continue
                if (p.z < SHOP) {
                    if (k === 0) {
                        result = shopFront(p, face, result)
                    } else {
                        const side = windowRow(face.across, p.z, face.width, 2, 0.03, 0.055, 0.15)
                        result = carve(result, side, face.into, RECESS, S.pane)
                    }
                    continue
                }
                const storey = clamp(Math.floor((p.z - SHOP) / STOREY), 0, height - 2)
                const mid = SHOP + (storey + 0.5) * STOREY
                const count = k < 2 ? style.windows : 2
                const outline = windowRow(
                    face.across,
                    p.z,
                    face.width,
                    count,
                    k < 2 ? style.half : 0.03,
                    style.tall,
                    mid
                )
                result = carve(result, outline, face.into, RECESS, S.pane)
            }
        }
        return nearer(result, hit(awning(p), S.awning))
    }
}

export function drawBuilding(
    color: HouseColor,
    height: number,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const style = STYLES[color]
    const top = buildingTop(height) + RISE + 0.01
    const reach = 0.42
    return renderSdf({
        field: buildingField(color, height),
        materials: [
            soft(style.wall),
            soft(style.trim),
            PANE,
            soft(style.roof),
            soft(style.awning),
            soft(style.door),
            PLANT
        ],
        texture: softTexture(-1),
        projection,
        region: lookRegion(projection, TOWN_LIGHT, reach, top),
        pixels,
        top,
        reach,
        lighting: TOWN_LIGHT,
        supersample
    })
}
