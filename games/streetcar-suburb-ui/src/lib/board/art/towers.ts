// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The town's buildings, of the kind that went up along the streetcar lines: a shop on the street
// under a striped awning, beside it the front door to the flats over it, and on the roof a garden
// with a raised bed for each storey, so that the roof alone tells how high the building is.
import { HouseColor, MAX_HEIGHT } from '@tabletop/streetcar-suburb'
import { clamp, noise3, type Raster, type Vec } from './noise.js'
import { BED, CROWN, TOWER, TOWN_SCALE, wallsAt } from '../townSizes.js'
import {
    block,
    hit,
    lookRegion,
    nearer,
    renderSdf,
    type Field,
    type Hit,
    type Projection
} from './sdf.js'
import { grown, soft, softTexture, TOWN_PAINTS } from './houses.js'
import { TOWN_LIGHT } from './townLight.js'

export const M = { wall: 0, trim: 1, pane: 2, door: 3, leaf: 4, leafDark: 5, deck: 6 } as const

export const OPENINGS: Record<HouseColor, { pane: string; door: string }> = {
    [HouseColor.Blue]: { pane: '#163a78', door: '#cfe0f7' },
    [HouseColor.Yellow]: { pane: '#8a5a0a', door: '#7a4d08' },
    [HouseColor.Black]: { pane: '#b4bac6', door: '#8f949f' },
    [HouseColor.White]: { pane: '#6d7f95', door: '#6d7f95' }
}
export const LEAF = '#5a9e3c'
export const LEAF_DARK = '#47893a'
const DECK = '#d3b98f'

// Where the front wall stands, the street before it at a lesser y.
export const FRONT = -TOWER.halfDepth
const FLAT_WINDOW = { at: 0.115, half: 0.062, foot: 0.062, head: 0.2 }
const SHOP_WINDOW = { x0: -0.2, x1: 0.06, foot: 0.05, head: 0.215, lights: 3 }
const AWNING = { x0: -0.222, x1: 0.082, top: 0.315, out: 0.06, drop: 0.05, hang: 0.024, stripes: 6 }
const DOOR = { at: 0.155, half: 0.036, head: 0.17, hood: 0.056 }

type Opening = { x0: number; x1: number; foot: number; head: number }

// A block on the front, standing `out` from the wall.
function onFront(p: Vec, at: Opening, out: number, round: number): number {
    return block(p, at.x0, at.x1, FRONT - out, FRONT + 0.03, at.foot, at.head, round)
}

// An opening let into the front, its sides what they were cut through.
function cut(p: Vec, wall: Hit, at: Opening, material: number): Hit {
    const hole = -block(p, at.x0, at.x1, FRONT - 0.05, FRONT + 0.012, at.foot, at.head, 0)
    if (hole <= wall.distance) return wall
    return hit(hole, p.y > FRONT + 0.008 ? material : wall.material)
}

// The bars between an opening's lights.
function bars(p: Vec, wall: Hit, at: Opening, lights: number, half: number): Hit {
    let result = wall
    for (let k = 1; k < lights; k++) {
        const x = at.x0 + ((at.x1 - at.x0) * k) / lights
        result = nearer(
            result,
            hit(onFront(p, { ...at, x0: x - half, x1: x + half }, 0.003, 0), M.trim)
        )
    }
    return result
}

// A pair of the flats' windows, over a pale sill.
function flatWindow(p: Vec, wall: Hit, x: number, floor: number): Hit {
    const at = {
        x0: x - FLAT_WINDOW.half,
        x1: x + FLAT_WINDOW.half,
        foot: floor + FLAT_WINDOW.foot,
        head: floor + FLAT_WINDOW.head
    }
    const sill = { x0: at.x0 - 0.01, x1: at.x1 + 0.01, foot: at.foot - 0.016, head: at.foot }
    const opened = cut(p, wall, at, M.pane)
    return bars(p, nearer(opened, hit(onFront(p, sill, 0.016, 0.002), M.trim)), at, 2, 0.008)
}

function shopWindow(p: Vec, wall: Hit): Hit {
    const { x0, x1, foot, head, lights } = SHOP_WINDOW
    const frame = { x0: x0 - 0.01, x1: x1 + 0.01, foot: foot - 0.012, head: head + 0.01 }
    const framed = nearer(wall, hit(onFront(p, frame, 0.008, 0.002), M.trim))
    return bars(p, cut(p, framed, SHOP_WINDOW, M.pane), SHOP_WINDOW, lights, 0.005)
}

// The awning over the shop's window, sloping out over the pavement to a valance.
function awning(p: Vec): Hit {
    const { x0, x1, top, out, drop, hang, stripes } = AWNING
    const ahead = FRONT - p.y
    const under = top - (clamp(ahead, 0, out) * drop) / out
    const slope = Math.max(
        Math.abs(p.z - under) * Math.cos(Math.atan2(drop, out)) - 0.006,
        ahead - out,
        -ahead - 0.01
    )
    const edge = top - drop
    const valance = Math.max(
        Math.abs(ahead - out + 0.004) - 0.005,
        p.z - edge - 0.004,
        edge - hang - p.z
    )
    const stripe = Math.floor(((p.x - x0) / (x1 - x0)) * stripes)
    const cloth = Math.max(Math.min(slope, valance), x0 - p.x, p.x - x1)
    return hit(cloth, stripe % 2 === 0 ? M.trim : M.pane)
}

// The flats' own front door, with a hood over it and a step before it.
function frontDoor(p: Vec, wall: Hit): Hit {
    const { at, half, head, hood } = DOOR
    const wide = (by: number) => ({ x0: at - by, x1: at + by })
    const frame = onFront(p, { ...wide(half + 0.012), foot: 0, head: head + 0.012 }, 0.008, 0.002)
    const opened = cut(
        p,
        nearer(wall, hit(frame, M.trim)),
        { ...wide(half), foot: -0.02, head },
        M.door
    )
    const step = onFront(p, { ...wide(half + 0.018), foot: -0.01, head: 0.014 }, 0.035, 0.003)
    const shelter = onFront(
        p,
        { ...wide(hood), foot: head + 0.03, head: head + 0.048 },
        0.05,
        0.004
    )
    return nearer(opened, hit(Math.min(step, shelter), M.trim))
}

// Noise from -1 to 1, its lumps `size` across.
function lumps(seed: number, size: number): (p: Vec) => number {
    const noise = noise3(seed)
    return (p) => 2 * noise(p.x / size, p.y / size, p.z / size) - 1
}
const moundAt = lumps(5, 0.034)
const leafAt = lumps(6, 0.013)

// A raised bed in a pale kerb, thick with low leafy planting of two greens.
function bed(p: Vec, index: number, z: number): Hit {
    const x = (index - (MAX_HEIGHT - 1) / 2) * BED.pitch
    const { halfWidth, halfDepth } = BED
    const boxed = (inset: number, high: number, round: number) =>
        block(
            p,
            x - halfWidth + inset,
            x + halfWidth - inset,
            -halfDepth + inset,
            halfDepth - inset,
            z,
            z + high,
            round
        )
    const kerb = hit(boxed(0, 0.03, 0.004), M.trim)
    const planting = boxed(0.012, 0.052, 0.014)
    if (planting > 0.03) return nearer(kerb, hit(planting - 0.01, M.leaf))
    // Planted alike however high the roof.
    const own = { x: p.x, y: p.y, z: p.z - z }
    const mound = moundAt(own)
    const leaf = leafAt(own)
    const leaves = planting - 0.006 * mound - 0.0045 * leaf
    return nearer(kerb, hit(leaves, mound + 0.5 * leaf < -0.12 ? M.leafDark : M.leaf))
}

// How far out of the walls the point lies, in plan.
function outOf(p: Vec): number {
    const qx = Math.abs(p.x) - TOWER.halfWidth + TOWER.corner
    const qy = Math.abs(p.y) - TOWER.halfDepth + TOWER.corner
    return (
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - TOWER.corner
    )
}
export const slab = (p: Vec, out: number, z0: number, z1: number) =>
    Math.max(out, z0 - p.z, p.z - z1)

// What a floor has on the walls from it up: over the street, a band at the floor and the flats'
// windows; on the ground, the shop and the front door.
function storeyFront(p: Vec, wall: Hit, level: number): Hit {
    if (level === 0) return nearer(frontDoor(p, shopWindow(p, wall)), awning(p))
    const z = wallsAt(level)
    const banded = nearer(wall, hit(slab(p, outOf(p) - 0.007, z - 0.009, z + 0.009), M.trim))
    return flatWindow(p, flatWindow(p, banded, -FLAT_WINDOW.at, z), FLAT_WINDOW.at, z)
}

// A cornice round the top of the walls, and the crown the garden's beds lie inside.
function roofing(p: Vec, top: number): Hit {
    const out = outOf(p)
    const crown = top + CROWN.rise
    const rim = (reach: number, wide: number, z0: number, z1: number) =>
        Math.max(slab(p, out - reach, z0, z1), reach - wide - out)
    const cornice = rim(0.004, 0.026, top - 0.016, top + 0.016)
    const coping = rim(0.006 - CROWN.in, 0.024, crown - 0.012, crown + 0.006)
    return nearer(
        hit(slab(p, out + CROWN.in, top, crown - 0.008), M.wall),
        hit(Math.min(cornice, coping), M.trim)
    )
}
export const bedded = (p: Vec, index: number, top: number) =>
    bed(p, index, top + CROWN.rise - 0.012)

function towerField(height: number): Field {
    const top = wallsAt(height)
    return (p) => {
        let result = hit(slab(p, outOf(p), 0, top), M.wall)
        for (let level = height - 1; level >= 0; level--) result = storeyFront(p, result, level)
        result = nearer(result, roofing(p, top))
        for (let k = 0; k < height; k++) result = nearer(result, bedded(p, k, top))
        return result
    }
}

// A storey by itself as it goes up, open at the top: its walls stand round a boarded floor laid out
// in rooms.
const OPEN = { wall: 0.022, deep: 0.04, partition: 0.008 }
function storeyField(level: number): Field {
    const [foot, top] = [level === 0 ? 0 : wallsAt(level), wallsAt(level + 1)]
    return (p) => {
        const out = outOf(p)
        const walls = hit(slab(p, out, foot, top), M.wall)
        const partitions = Math.min(
            Math.abs(p.x - 0.03) - OPEN.partition,
            Math.max(Math.abs(p.y + 0.01) - OPEN.partition, 0.03 - p.x),
            Math.max(Math.abs(p.y - 0.05) - OPEN.partition, p.x - 0.03)
        )
        const rooms = Math.max(out + OPEN.wall, top - OPEN.deep - p.z, -partitions)
        const floor = p.z < top - OPEN.deep + 0.004 && out < -OPEN.wall - 0.002
        const opened = -rooms > walls.distance ? hit(-rooms, floor ? M.deck : M.trim) : walls
        return storeyFront(p, opened, level)
    }
}

function fieldOf(part: TowerPart): Field {
    switch (part.kind) {
        case 'tower':
        case 'shadow':
            return towerField(part.height)
        case 'storey':
            return storeyField(part.level)
        case 'roof':
            return (p) => roofing(p, wallsAt(1))
        case 'bed':
            return (p) => bedded(p, part.index, wallsAt(1))
    }
}

// A whole tower or its shadow; or what goes into one as it is built: a storey, and the roof and each
// bed of its garden, drawn as they lie on a tower of one storey.
export type TowerPart =
    | { kind: 'tower' | 'shadow'; height: number }
    | { kind: 'storey'; level: number }
    | { kind: 'roof' }
    | { kind: 'bed'; index: number }

export function drawTower(
    color: HouseColor,
    part: TowerPart,
    projection: Projection,
    pixels: number,
    supersample: number | undefined
): Raster {
    const paint = TOWN_PAINTS[color]
    const { pane, door } = OPENINGS[color]
    const height = 'height' in part ? part.height : part.kind === 'storey' ? part.level + 1 : 1
    const top = (wallsAt(height) + CROWN.rise + 0.06) * TOWN_SCALE
    const reach = 0.36 * TOWN_SCALE
    const own = fieldOf(part)
    return renderSdf({
        // Its reliefs overstate how near they are.
        field: grown((p) => {
            const { distance, material } = own(p)
            return hit(distance * 0.7, material)
        }, TOWN_SCALE),
        materials: [paint.main, paint.second, pane, door, LEAF, LEAF_DARK, DECK].map(soft),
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
