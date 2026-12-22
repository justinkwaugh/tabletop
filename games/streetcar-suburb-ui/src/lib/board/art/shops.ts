// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The town's buildings, in simple masses: a shop on the ground floor under a plain awning, and a
// storey of flats for each cube above, a slab standing out at every floor so the storeys count at a
// glance. Each colour keeps a shape of its own: blue a band of glass round every storey, yellow
// three windows to a storey, black two tall ones, white the band of glass on a rounded block.
import { HouseColor } from '@tabletop/streetcar-suburb'
import { clamp, linear, type Raster, type Vec } from './noise.js'
import {
    hit,
    lookRegion,
    nearer,
    renderSdf,
    type Field,
    type Material,
    type Projection
} from './sdf.js'
import { PANE, softTexture } from './houses.js'
import { TOWN_LIGHT } from './townLight.js'

const S = { wall: 0, slab: 1, pane: 2, roof: 3, awning: 4 } as const

const soft = (hex: string): Material => ({
    albedo: linear(hex),
    specular: 0.03,
    shininess: 16,
    sheen: 0.02,
    reflect: 0.02
})

type Front = 'band' | 'three' | 'two' | 'rounded'

const STYLES: Record<
    HouseColor,
    { front: Front; wall: string; slab: string; roof: string; awning: string; corner: number }
> = {
    [HouseColor.Blue]: {
        front: 'band',
        roof: '#a9bdd6',
        wall: '#5f86b8',
        slab: '#dde2e8',
        awning: '#3f5f88',
        corner: 0.012
    },
    [HouseColor.Yellow]: {
        front: 'three',
        roof: '#eedca6',
        wall: '#e0bd62',
        slab: '#f1ead8',
        awning: '#b38a3c',
        corner: 0.012
    },
    [HouseColor.Black]: {
        front: 'two',
        roof: '#76787e',
        wall: '#46484e',
        slab: '#a8a59e',
        awning: '#2a2b2f',
        corner: 0.012
    },
    [HouseColor.White]: {
        front: 'rounded',
        roof: '#f4f1ea',
        wall: '#ebe7dd',
        slab: '#ffffff',
        awning: '#9aa2aa',
        corner: 0.07
    }
}

// In space widths: the block's half width and half depth, the shop's height and each storey's.
const HALF_W = 0.26
const HALF_D = 0.19
const SHOP = 0.21
const STOREY = 0.19
const RECESS = 0.012

export function buildingTop(height: number): number {
    return SHOP + (height - 1) * STOREY
}

// A rounded rectangle in plan, from z0 to z1, its top and bottom edges rounded by `edge`.
function slab(
    p: Vec,
    hx: number,
    hy: number,
    r: number,
    z0: number,
    z1: number,
    edge = 0.006
): number {
    const qx = Math.abs(p.x) - hx + r
    const qy = Math.abs(p.y) - hy + r
    const plan = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
    const dz = Math.abs(p.z - (z0 + z1) / 2) - (z1 - z0) / 2 + edge
    const d = plan + edge
    return Math.min(Math.max(d, dz), 0) + Math.hypot(Math.max(d, 0), Math.max(dz, 0)) - edge
}

type Face = { into: number; across: number; width: number }

function faces(p: Vec): Face[] {
    return [
        { into: p.y + HALF_D, across: p.x, width: HALF_W },
        { into: HALF_D - p.y, across: -p.x, width: HALF_W },
        { into: p.x + HALF_W, across: -p.y, width: HALF_D },
        { into: HALF_W - p.x, across: p.y, width: HALF_D }
    ]
}

// How far a point on a face lies outside the storey's windows (negative inside one).
function windows(front: Front, face: Face, z: number, z0: number, z1: number): number {
    const mid = (z0 + z1) / 2
    switch (front) {
        case 'band':
        case 'rounded': {
            const span = face.width - (front === 'rounded' ? 0.08 : 0.04)
            return Math.max(Math.abs(face.across) - span, Math.abs(z - mid) - 0.045)
        }
        case 'three':
        case 'two': {
            const count = front === 'three' ? 3 : 2
            const span = face.width - 0.05
            const pitch = (2 * span) / count
            const k = clamp(Math.floor((face.across + span) / pitch), 0, count - 1)
            const centre = -span + (k + 0.5) * pitch
            const half = front === 'three' ? 0.035 : 0.028
            const tall = front === 'three' ? 0.045 : 0.062
            return Math.max(Math.abs(face.across - centre) - half, Math.abs(z - mid) - tall)
        }
    }
}

function buildingField(color: HouseColor, height: number): Field {
    const style = STYLES[color]
    const top = buildingTop(height)
    const r = style.corner
    return (p) => {
        let result = hit(slab(p, HALF_W, HALF_D, r, 0, top), S.wall)
        // A slab at every floor, and the roof's, standing out from the walls.
        for (let floor = 1; floor <= height; floor++) {
            const z = floor === height ? top : SHOP + (floor - 1) * STOREY
            const thick = floor === height ? 0.026 : 0.014
            result = nearer(
                result,
                hit(
                    slab(
                        p,
                        HALF_W + 0.012,
                        HALF_D + 0.012,
                        r + 0.012,
                        z - thick / 2,
                        z + thick / 2,
                        0.005
                    ),
                    S.slab
                )
            )
        }
        result = nearer(
            result,
            hit(
                slab(
                    p,
                    HALF_W - 0.03,
                    HALF_D - 0.03,
                    Math.max(0, r - 0.03),
                    top,
                    top + 0.016,
                    0.004
                ),
                S.roof
            )
        )
        if (height >= 2) {
            // A stair hut on the roof.
            const hut = slab(
                { x: p.x - 0.09, y: p.y - 0.05, z: p.z },
                0.06,
                0.05,
                0.01,
                top,
                top + 0.07,
                0.006
            )
            result = nearer(result, hit(hut, S.slab))
        }
        for (const [k, face] of faces(p).entries()) {
            if (face.into > RECESS + 0.02 || face.into < -0.03) continue
            let cut: number
            if (p.z < SHOP - 0.02) {
                // The shop: one wide window across the front, smaller ones round its sides.
                cut =
                    k === 0
                        ? Math.max(
                              Math.abs(face.across) - (face.width - 0.05),
                              Math.abs(p.z - 0.095) - 0.07
                          )
                        : windows(style.front, face, p.z, 0.04, SHOP - 0.04)
            } else {
                const storey = clamp(Math.floor((p.z - SHOP) / STOREY), 0, height - 2)
                const z0 = SHOP + storey * STOREY + 0.012
                cut = windows(style.front, face, p.z, z0, z0 + STOREY - 0.024)
            }
            const carve = Math.max(cut, face.into - RECESS, -face.into - 0.02)
            if (-carve > result.distance) result = hit(-carve, S.pane)
        }
        // A plain awning over the shop window.
        const out = -(p.y + HALF_D)
        const surface = SHOP - 0.035 - Math.max(0, Math.min(1, out / 0.07)) * 0.035
        const awning = Math.max(
            Math.abs(p.z - surface) - 0.008,
            -out,
            out - 0.07,
            Math.abs(p.x) - (HALF_W - 0.04)
        )
        return nearer(result, hit(awning, S.awning))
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
    const top = buildingTop(height) + 0.08
    const reach = 0.34
    return renderSdf({
        field: buildingField(color, height),
        materials: [soft(style.wall), soft(style.slab), PANE, soft(style.roof), soft(style.awning)],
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
