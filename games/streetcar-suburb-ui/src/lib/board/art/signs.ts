// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// A planned house's lot: a builder's sign on two posts, its board in the house's colour under a
// plain house in the ink that reads on it, so a lot whose house may still be taken looks like
// neither a house nor a building.
import { HouseColor } from '@tabletop/streetcar-suburb'
import { fractal3, linear, noise3, type Raster, type Vec } from './noise.js'
import { block, hit, lookRegion, nearer, renderSdf, type Hit, type Projection } from './sdf.js'
import { grown, soft, TOWN_PAINTS } from './houses.js'
import { TOWN_LIGHT } from './townLight.js'
import type { SignPart } from '../looks.js'
import { TOWN_SCALE } from '../townSizes.js'

const M = { board: 0, rim: 1, post: 2 } as const

const INKS: Record<HouseColor, { ink: string; rim: string }> = {
    [HouseColor.Blue]: { ink: '#f7f5ee', rim: '#f7f4ea' },
    [HouseColor.Yellow]: { ink: '#3b2e05', rim: '#f7f4ea' },
    [HouseColor.Black]: { ink: '#f4f1e8', rim: '#0c0d10' },
    [HouseColor.White]: { ink: '#2f3236', rim: '#7d838c' }
}
const POST = '#8a6236'

// The board's middle, its half width and half height, and how far it leans back, in radians.
type Sign = { y: number; z: number; halfWidth: number; halfHeight: number; lean: number }
const TILTED: Sign = { y: -0.08, z: 0.34, halfWidth: 0.24, halfHeight: 0.19, lean: 0.42 }
// Seen from straight above it leans further back, to face the viewer as squarely.
const ABOVE: Sign = { y: -0.05, z: 0.24, halfWidth: 0.25, halfHeight: 0.21, lean: 0.95 }

// A point on the sign's own terms: across the board, up it, and out from its face.
function onSign(p: Vec, sign: Sign): { across: number; up: number; out: number } {
    const y = p.y - sign.y
    const z = p.z - sign.z
    const sin = Math.sin(sign.lean)
    const cos = Math.cos(sign.lean)
    return { across: p.x, up: y * sin + z * cos, out: -y * cos + z * sin }
}

// The painted house's outline, about two units tall round its middle; negative inside.
function paintedHouse(x: number, y: number): number {
    const walls = Math.max(Math.abs(x) - 0.62, -y - 0.82, y - 0.12)
    const roof = Math.max((Math.abs(x) * 0.72 + y - 0.86) * 0.81, -y + 0.05)
    const chimney = Math.max(Math.abs(x - 0.52) - 0.13, 0.2 - y, y - 0.8)
    const door = Math.max(Math.abs(x) - 0.17, -y - 0.9, y + 0.22)
    return Math.max(Math.min(walls, roof, chimney), -door)
}

function signField(p: Vec, sign: Sign): Hit {
    const { across, up, out } = onSign(p, sign)
    // A slab of the board `inset` from its edge, between two depths, its corners rounded.
    const slab = (inset: number, back: number, front: number, round: number) =>
        Math.max(
            Math.hypot(
                Math.max(Math.abs(across) - sign.halfWidth + inset + round, 0),
                Math.max(Math.abs(up) - sign.halfHeight + inset + round, 0)
            ) - round,
            back - out,
            out - front
        )
    let result = nearer(
        hit(slab(0, -0.012, 0.008, 0.02), M.rim),
        hit(slab(0.016, 0, 0.013, 0.012), M.board)
    )
    // The posts stand behind the board, short of its top.
    for (const x of [-sign.halfWidth * 0.66, sign.halfWidth * 0.66]) {
        const post = block(
            p,
            x - 0.018,
            x + 0.018,
            sign.y + 0.006,
            sign.y + 0.036,
            0,
            sign.z - 0.02,
            0.003
        )
        result = nearer(result, hit(post, M.post))
    }
    return result
}

// Faintly mottled, as the houses are.
const mottle = fractal3(noise3(41), 3)

export function drawSign(
    color: HouseColor,
    part: SignPart,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const paint = INKS[color]
    const sign = projection.depth === 1 ? ABOVE : TILTED
    const ink = linear(paint.ink)
    const top = 0.56 * TOWN_SCALE
    const reach = 0.36 * TOWN_SCALE
    return renderSdf({
        field: grown((p) => signField(p, sign), TOWN_SCALE),
        materials: [soft(TOWN_PAINTS[color].main), soft(paint.rim), soft(POST)],
        texture: (material, at) => {
            const p = { x: at.x / TOWN_SCALE, y: at.y / TOWN_SCALE, z: at.z / TOWN_SCALE }
            const shade = 0.96 + 0.08 * mottle(p.x * 14, p.y * 14, p.z * 14)
            if (material !== M.board) return { shade }
            const { across, up, out } = onSign(p, sign)
            const size = sign.halfHeight * 0.88
            const painted = out > 0.009 && paintedHouse(across / size, up / size) < 0
            return painted ? { shade, albedo: ink } : { shade }
        },
        projection,
        region: lookRegion(projection, TOWN_LIGHT, reach, top),
        pixels,
        top,
        reach,
        lighting: TOWN_LIGHT,
        supersample,
        layer: part === 'standing' ? undefined : part === 'shadow' ? 'shadow' : 'piece'
    })
}
