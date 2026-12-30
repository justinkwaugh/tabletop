// Only the /looks page runs this. Quieter buildings for the town, drawn at the houses' level of
// detail; the game does not show them. To see one there, set LOW_TOWERS below and run
//   pnpm run render-looks --sheets=tilt,top --only=building
// Only whole buildings and their shadows are drawn so: while one goes up its storeys and roof are
// still those of `towers.ts`.
//
// Each keeps the roof garden, with a bed for each storey, and the size of today's buildings, so
// that `towerOutline` in `cover.ts` still holds.
import type { HouseColor } from '@tabletop/streetcar-suburb'
import { clamp, linear, linearChannel, srgb, type Raster, type Rgb, type Vec } from './noise.js'
import { CROWN, TOWER, TOWN_SCALE, wallsAt } from '../townSizes.js'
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
import { grown, soft, softTexture, TOWN_PAINTS } from './houses.js'
import { TOWN_LIGHT } from './townLight.js'
import { bedded, FRONT, LEAF, LEAF_DARK, M, OPENINGS, slab } from './towers.js'

// - shop: today's shop, its windows single panes and its awning in broad stripes, without sills,
//   window bars, the door's hood or its step.
// - block: a plain apartment block, three square windows to a floor and a door in the middle.
// - balcony: that block with a long pale balcony to each floor over the street.
// - modern: a round-cornered block, a band of windows running round every floor.
export type LowDesign = 'shop' | 'block' | 'balcony' | 'modern'

// How far the windows and doors stand out from the walls: 1 as on today's buildings, 0 not at all.
// Tried at 1, 0.75, 0.5 and 0.3: at 0.5 the storeys still count in every colour; at 0.3 the black
// building's windows are all but lost.
export type LowTowers = { design: LowDesign; contrast: number }

export const LOW_TOWERS: LowTowers | undefined = undefined

// The awning's darker stripes keep their full colour.
const STRIPE = 6

type Bounds = { x0: number; x1: number; foot: number; head: number }
const around = (x: number, half: number, foot: number, head: number): Bounds => ({
    x0: x - half,
    x1: x + half,
    foot,
    head
})

const all = (first: Hit, ...rest: readonly Hit[]): Hit => rest.reduce(nearer, first)

// A block on the front, standing `out` from the wall.
function onFront(p: Vec, at: Bounds, out: number, material: number, round = 0.004): Hit {
    return hit(block(p, at.x0, at.x1, FRONT - out, FRONT + 0.02, at.foot, at.head, round), material)
}

// An opening let `deep` into the front, which stands `out` from the wall there.
function cut(p: Vec, wall: Hit, at: Bounds, material: number, out = 0, deep = 0.016): Hit {
    const back = FRONT - out + deep
    const hole = -block(p, at.x0, at.x1, FRONT - out - 0.06, back, at.foot, at.head, 0)
    if (hole <= wall.distance) return wall
    return hit(hole, p.y > back - 0.004 ? material : wall.material)
}

// How far out of the walls the point lies, in plan.
function outOf(p: Vec, corner: number): number {
    const qx = Math.abs(p.x) - TOWER.halfWidth + corner
    const qy = Math.abs(p.y) - TOWER.halfDepth + corner
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - corner
}

const rim = (p: Vec, out: number, reach: number, wide: number, z0: number, z1: number) =>
    Math.max(slab(p, out - reach, z0, z1), reach - wide - out)

// A cornice round the top of the walls, and a coping round the crown.
function corniced(p: Vec, out: number, top: number): Hit {
    const crown = top + CROWN.rise
    const cornice = rim(p, out, 0.004, 0.028, top - 0.018, top + 0.016)
    const coping = rim(p, out, -0.014, 0.024, crown - 0.012, crown + 0.006)
    return nearer(
        hit(slab(p, out + CROWN.in, top, crown - 0.008), M.wall),
        hit(Math.min(cornice, coping), M.trim)
    )
}

// One plain pale band round the crown.
function capped(p: Vec, out: number, top: number): Hit {
    const crown = top + CROWN.rise
    return nearer(
        hit(slab(p, out + CROWN.in, top, crown - 0.012), M.wall),
        hit(rim(p, out, 0.006, 0.032, top - 0.012, crown + 0.004), M.trim)
    )
}

// The front door in its pale frame.
function door(p: Vec, wall: Hit, x: number, half: number, head: number): Hit {
    const framed = nearer(wall, onFront(p, around(x, half + 0.016, 0, head + 0.015), 0.007, M.trim))
    return cut(p, framed, around(x, half, -0.02, head), M.door, 0.007, 0.02)
}

const SHOP_WINDOW = { x0: -0.2, x1: 0.06, foot: 0.05, head: 0.21 }
const AWNING = { x0: -0.222, x1: 0.082, top: 0.315, out: 0.062, stripes: 5 }

// Sloping out over the shop's window to a valance.
function awning(p: Vec): Hit {
    const { x0, x1, top, out, stripes } = AWNING
    const ahead = FRONT - p.y
    const under = top - clamp(ahead, 0, out) * 0.8
    const slope = Math.max(Math.abs(p.z - under) * 0.78 - 0.006, ahead - out, -ahead - 0.01)
    const valance = Math.max(Math.abs(ahead - out + 0.004) - 0.005, p.z - 0.268, 0.236 - p.z)
    const cloth = Math.max(Math.min(slope, valance), x0 - p.x, p.x - x1)
    const stripe = Math.floor(((p.x - x0) / (x1 - x0)) * stripes)
    return hit(cloth, stripe % 2 === 0 ? M.trim : STRIPE)
}

const floorOf = (level: number) => (level === 0 ? 0 : wallsAt(level))

function shop(p: Vec, height: number): Hit {
    const top = wallsAt(height)
    const out = outOf(p, TOWER.corner)
    let result = hit(slab(p, out, 0, top), M.wall)
    for (let level = 1; level < height; level++) {
        const z = floorOf(level)
        result = nearer(result, hit(slab(p, out - 0.006, z - 0.009, z + 0.009), M.trim))
        for (const x of [-0.115, 0.115]) {
            result = cut(p, result, around(x, 0.058, z + 0.062, z + 0.195), M.pane)
        }
    }
    result = cut(p, result, SHOP_WINDOW, M.pane)
    const { foot, head } = SHOP_WINDOW
    result = nearer(result, onFront(p, around(-0.07, 0.006, foot, head), 0.003, M.trim, 0))
    return all(door(p, result, 0.155, 0.036, 0.178), awning(p), corniced(p, out, top))
}

function apartments(p: Vec, height: number): Hit {
    const top = wallsAt(height)
    const out = outOf(p, TOWER.corner)
    let result = hit(slab(p, out, 0, top), M.wall)
    for (let level = 0; level < height; level++) {
        const foot = floorOf(level) + (level === 0 ? 0.12 : 0.065)
        for (const x of level === 0 ? [-0.15, 0.15] : [-0.15, 0, 0.15]) {
            result = cut(p, result, around(x, 0.044, foot, foot + 0.13), M.pane)
        }
    }
    const canopy = onFront(p, around(0, 0.078, 0.222, 0.242), 0.055, M.trim)
    return all(door(p, result, 0, 0.04, 0.19), canopy, capped(p, out, top))
}

function balconies(p: Vec, height: number): Hit {
    const top = wallsAt(height)
    const out = outOf(p, TOWER.corner)
    let result = hit(slab(p, out, 0, top), M.wall)
    for (let level = 1; level < height; level++) {
        const z = floorOf(level)
        for (const x of [-0.105, 0.105]) {
            result = cut(p, result, around(x, 0.076, z + 0.01, z + 0.205), M.pane)
        }
        const balcony = around(0, 0.212, z - 0.014, z + 0.062)
        result = nearer(result, onFront(p, balcony, 0.062, M.trim, 0.006))
    }
    for (const x of [-0.15, 0.15]) result = cut(p, result, around(x, 0.05, 0.1, 0.235), M.pane)
    return nearer(door(p, result, 0, 0.04, 0.19), capped(p, out, top))
}

const BAND = { corner: 0.08, deep: 0.014, high: 0.115, pitch: 0.115, mullion: 0.007 }

function modern(p: Vec, height: number): Hit {
    const top = wallsAt(height)
    const out = outOf(p, BAND.corner)
    // How far along the front from the nearest bar between two windows.
    const bar = Math.abs(p.x - Math.round(p.x / BAND.pitch) * BAND.pitch)
    let result = hit(slab(p, out, 0, top), M.wall)
    for (let level = 0; level < height; level++) {
        const foot = floorOf(level) + (level === 0 ? 0.125 : 0.07)
        const head = foot + BAND.high
        const groove = Math.min(out + BAND.deep, p.z - foot, head - p.z)
        const atDoor = level === 0 && Math.abs(p.x) < 0.085 && p.y < 0
        if (groove > result.distance && !atDoor) {
            const glass = out < 0.004 - BAND.deep && bar >= BAND.mullion
            result = hit(groove, glass ? M.pane : M.wall)
        }
        result = nearer(result, hit(slab(p, out - 0.016, head, head + 0.018), M.trim))
    }
    return nearer(door(p, result, 0, 0.04, 0.195), capped(p, out, top))
}

const DESIGNS: Record<LowDesign, (p: Vec, height: number) => Hit> = {
    shop,
    block: apartments,
    balcony: balconies,
    modern
}

function lowField(design: LowDesign, height: number): Field {
    const top = wallsAt(height)
    return (p) => {
        let result = DESIGNS[design](p, height)
        for (let k = 0; k < height; k++) result = nearer(result, bedded(p, k, top))
        return result
    }
}

// The wall's paint, `share` of the way as it looks to the opening's.
function toward(wall: string, opening: string, share: number): Material {
    const [from, to] = [linear(wall), linear(opening)]
    const between = (k: 0 | 1 | 2) =>
        linearChannel(srgb(from[k]) + (srgb(to[k]) - srgb(from[k])) * share)
    const albedo: Rgb = [between(0), between(1), between(2)]
    return { ...soft(wall), albedo }
}

export function drawLowTower(
    { design, contrast }: LowTowers,
    color: HouseColor,
    part: { kind: 'tower' | 'shadow'; height: number },
    projection: Projection,
    pixels: number,
    supersample: number | undefined
): Raster {
    const { main, second } = TOWN_PAINTS[color]
    const { pane, door: leaf } = OPENINGS[color]
    const top = (wallsAt(part.height) + CROWN.rise + 0.06) * TOWN_SCALE
    const reach = 0.36 * TOWN_SCALE
    const own = lowField(design, part.height)
    return renderSdf({
        // Its reliefs overstate how near they are.
        field: grown((p) => {
            const { distance, material } = own(p)
            return hit(distance * 0.7, material)
        }, TOWN_SCALE),
        materials: [
            soft(main),
            soft(second),
            toward(main, pane, contrast),
            toward(main, leaf, contrast),
            soft(LEAF),
            soft(LEAF_DARK),
            soft(pane)
        ],
        texture: softTexture,
        projection,
        region: lookRegion(projection, TOWN_LIGHT, reach, top),
        pixels,
        top,
        reach,
        lighting: TOWN_LIGHT,
        supersample,
        layer: part.kind === 'shadow' ? 'shadow' : 'piece'
    })
}
