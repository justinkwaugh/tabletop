// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The town's buildings, as blocks of flats in simple masses, as the designer's own cubes are
// printed: a storey of flats for each cube, every one alike, with windows let into the walls and a
// band round the walls at each floor, so the storeys count as the cubes do, and a door in the
// middle of the ground floor's front. Only the bands stand out from the walls: windows and door are
// a deeper tone of them. They stand tall and narrow on their lots, as a stack of cubes does. A false front rises over the flat roof at the street side, shaped for
// each colour: blue level with a cornice, yellow stepped, black with two corner piers, white curved.
import { HouseColor } from '@tabletop/streetcar-suburb'
import { clamp, type Raster, type Vec } from './noise.js'
import { BLOCK, TOWN_SCALE, wallsAt } from '../townSizes.js'
import {
    block,
    hit,
    lookRegion,
    nearer,
    renderSdf,
    type Field,
    type Hit,
    type LookLayer,
    type Projection
} from './sdf.js'
import { GLASS, grown, soft, softTexture } from './houses.js'
import { TOWN_LIGHT } from './townLight.js'

const S = { wall: 0, trim: 1, pane: 2, roof: 3 } as const

type Front = 'cornice' | 'stepped' | 'piers' | 'curved'

type Style = {
    front: Front
    wall: string
    trim: string
    roof: string
    // Windows to a storey on the street front, and each one's half width and half height.
    windows: number
    half: number
    tall: number
}

const STYLES: Record<HouseColor, Style> = {
    [HouseColor.Blue]: {
        front: 'cornice',
        wall: '#4583d4',
        trim: '#e8edf3',
        roof: '#22549a',
        windows: 3,
        half: 0.042,
        tall: 0.045
    },
    [HouseColor.Yellow]: {
        front: 'stepped',
        wall: '#f3c232',
        trim: '#fbf3dc',
        roof: '#c27f17',
        windows: 3,
        half: 0.03,
        tall: 0.05
    },
    [HouseColor.Black]: {
        front: 'piers',
        wall: '#33353b',
        trim: '#a9abb0',
        roof: '#1d1e22',
        windows: 2,
        half: 0.032,
        tall: 0.058
    },
    [HouseColor.White]: {
        front: 'curved',
        wall: '#f8f6ef',
        trim: '#8c98a8',
        roof: '#959ca6',
        windows: 2,
        half: 0.05,
        tall: 0.045
    }
}

// In space widths.
const { halfWidth: HALF_W, halfDepth: HALF_D } = BLOCK
// The storey the windows' heights are given for; a lower one has them lower to match.
const FULL_STOREY = 0.29
// The most any false front rises.
const RISE = 0.14
const RECESS = 0.014
// The roof's low parapet round the back and sides, and the false front's thickness.
const PARAPET = 0.022
const WALL = 0.022

// How far over the roof the false front rises at `x` across it (its own outline, a 2D distance
// in x and z from the roof line at z = 0; negative inside).
function frontOutline(front: Front, x: number, z: number): number {
    const across = Math.abs(x) - HALF_W
    switch (front) {
        case 'cornice':
            return Math.max(across, z - 0.09)
        case 'stepped':
            return Math.min(Math.max(across, z - 0.07), Math.max(Math.abs(x) - 0.08, z - 0.13))
        case 'piers':
            return Math.min(
                Math.max(across, z - 0.07),
                Math.max(across, -Math.abs(x) + HALF_W - 0.04, z - 0.12)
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
    const top = wallsAt(height)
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
    // A band standing a little out of the walls at each floor.
    for (let floor = 1; floor < height; floor++) {
        const z = wallsAt(floor)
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
    // The false front over the street, as thick as a wall, with a coping along its top.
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

// The entrance, in the middle of the ground floor's front.
const DOOR = { half: 0.03, head: 0.186 }
const entrance = (p: Vec, face: Face) =>
    Math.max(Math.abs(face.across) - DOOR.half, p.z - DOOR.head)

function buildingField(color: HouseColor, height: number): Field {
    const style = STYLES[color]
    const top = wallsAt(height)
    return (own) => {
        const p = { x: own.x, y: own.y + BLOCK.forward, z: own.z }
        let result = massOf(style, height, p)
        if (p.z >= top) return result
        const storey =
            p.z < BLOCK.ground
                ? 0
                : clamp(1 + Math.floor((p.z - BLOCK.ground) / BLOCK.storey), 1, height - 1)
        const foot = wallsAt(storey)
        const head = wallsAt(storey + 1)
        for (const [k, face] of faces(p).entries()) {
            if (face.into > RECESS + 0.04 || face.into < -0.03) continue
            // The ground floor's front has two windows, either side of the door.
            const front = k < 2 && !(k === 0 && storey === 0)
            const outline = windowRow(
                face.across,
                p.z,
                face.width,
                front ? style.windows : 2,
                front ? style.half : 0.03,
                ((style.tall + 0.02) * (head - foot)) / FULL_STOREY,
                (foot + head) / 2
            )
            result = carve(result, outline, face.into, RECESS, S.pane)
            if (k === 0 && storey === 0) {
                result = carve(result, entrance(p, face), face.into, RECESS, S.pane)
            }
        }
        return result
    }
}

export function drawBuilding(
    color: HouseColor,
    height: number,
    projection: Projection,
    pixels: number,
    supersample: number | undefined,
    layer: LookLayer
): Raster {
    const style = STYLES[color]
    const top = (wallsAt(height) + RISE + 0.01) * TOWN_SCALE
    const reach = 0.36 * TOWN_SCALE
    return renderSdf({
        field: grown(buildingField(color, height), TOWN_SCALE),
        materials: [soft(style.wall), soft(style.trim), soft(GLASS[color]), soft(style.roof)],
        texture: softTexture(-1),
        projection,
        region: lookRegion(projection, TOWN_LIGHT, reach, top),
        pixels,
        top,
        reach,
        lighting: TOWN_LIGHT,
        supersample,
        layer
    })
}
