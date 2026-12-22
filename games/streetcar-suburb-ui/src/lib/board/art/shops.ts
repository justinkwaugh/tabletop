// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// The town's buildings: a shop on the ground floor and a storey of flats for each cube above, a
// ledge at every floor so the storeys count at a glance. Each colour has its own street front:
// blue a glazed modern block, yellow a stucco walk-up with balconies, black a brick loft with a
// water tank, white a rounded deco block with a roof garden.
import { HouseColor } from '@tabletop/streetcar-suburb'
import {
    clamp,
    fractal3,
    linear,
    noise3,
    random,
    smoothstep,
    type Raster,
    type Vec
} from './noise.js'
import {
    block,
    DAYLIGHT,
    hit,
    lookRegion,
    nearer,
    renderSdf,
    roundCylinder,
    sphere,
    type Field,
    type Hit,
    type Material,
    type Projection,
    type Texture
} from './sdf.js'
import { GLASS, leafDetail, LEAF } from './houses.js'

const S = {
    wall: 0,
    trim: 1,
    glass: 2,
    roof: 3,
    door: 4,
    awning: 5,
    leaf: 6,
    metal: 7,
    plinth: 8,
    timber: 9
} as const

const matte = (hex: string, rest: Partial<Material> = {}): Material => ({
    albedo: linear(hex),
    specular: 0.05,
    shininess: 24,
    sheen: 0.02,
    reflect: 0.03,
    ...rest
})

type Front = 'glazed' | 'stucco' | 'brick' | 'deco'

type Style = {
    front: Front
    wall: string
    trim: string
    roof: string
    awning: string
    stripe: string
    door: string
    // The block's corners rounded in plan.
    corner: number
}

const STYLES: Record<HouseColor, Style> = {
    [HouseColor.Blue]: {
        front: 'glazed',
        wall: '#3f6fae',
        trim: '#dfe4ea',
        roof: '#62758f',
        awning: '#2b5698',
        stripe: '#eef2f7',
        door: '#24344a',
        corner: 0.008
    },
    [HouseColor.Yellow]: {
        front: 'stucco',
        wall: '#e7ba45',
        trim: '#f6efdc',
        roof: '#b39563',
        awning: '#c4852a',
        stripe: '#f8f1e0',
        door: '#3d5f3a',
        corner: 0.006
    },
    [HouseColor.Black]: {
        front: 'brick',
        wall: '#3a3a3e',
        trim: '#c9c3b8',
        roof: '#3d3f44',
        awning: '#1f2023',
        stripe: '#a8a39a',
        door: '#7d2e24',
        corner: 0.004
    },
    [HouseColor.White]: {
        front: 'deco',
        wall: '#f0ece2',
        trim: '#ffffff',
        roof: '#cfc9bd',
        awning: '#9aa3ab',
        stripe: '#ffffff',
        door: '#2f4d6c',
        corner: 0.07
    }
}

function materials(style: Style): Material[] {
    return [
        matte(
            style.wall,
            style.front === 'glazed' ? { specular: 0.2, shininess: 50, reflect: 0.1 } : {}
        ),
        matte(style.trim, { specular: 0.08 }),
        GLASS,
        matte(style.roof),
        matte(style.door, { specular: 0.3, shininess: 40 }),
        matte(style.awning, { sheen: 0.04 }),
        LEAF,
        matte('#4b4f55', { specular: 0.4, shininess: 40, reflect: 0.15 }),
        matte('#8e8a82'),
        matte('#7a5a3c')
    ]
}

// In space widths: the block's half width and half depth, the shop's height and each storey's.
const HALF_W = 0.27
const HALF_D = 0.19
const SHOP = 0.23
const STOREY = 0.2
const LEDGE = 0.012
const RECESS = 0.013

export function buildingTop(height: number): number {
    return SHOP + (height - 1) * STOREY
}

// A rounded rectangle in plan, from z0 to z1.
function slab(p: Vec, hx: number, hy: number, r: number, z0: number, z1: number): number {
    const qx = Math.abs(p.x) - hx + r
    const qy = Math.abs(p.y) - hy + r
    const plan = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
    const dz = Math.max(z0 - p.z, p.z - z1)
    return Math.min(Math.max(plan, dz), 0) + Math.hypot(Math.max(plan, 0), Math.max(dz, 0))
}

type Face = { into: number; across: number; width: number }

// For each wall, how far a point lies inside it, where along it, and how wide it is.
function faces(p: Vec): Face[] {
    return [
        { into: p.y + HALF_D, across: p.x, width: HALF_W },
        { into: HALF_D - p.y, across: -p.x, width: HALF_W },
        { into: p.x + HALF_W, across: -p.y, width: HALF_D },
        { into: HALF_W - p.x, across: p.y, width: HALF_D }
    ]
}

// The windows of one storey band (z0–z1) on a face, cut `RECESS` deep: whether the point is in
// one, and if so on its pane.
function windowCut(
    style: Style,
    face: Face,
    z: number,
    z0: number,
    z1: number,
    front: boolean
): number {
    const mid = (z0 + z1) / 2
    const span = face.width - (style.front === 'deco' ? 0.08 : 0.04)
    switch (style.front) {
        case 'glazed':
        case 'deco': {
            // One band of glass along the storey.
            const half = style.front === 'deco' ? 0.04 : 0.05
            return Math.max(Math.abs(face.across) - span, Math.abs(z - mid) - half)
        }
        case 'brick': {
            // Tall windows with round heads, three across the front, two on the sides.
            const count = front ? 3 : 2
            const pitch = (2 * span) / count
            const k = clamp(Math.floor((face.across + span) / pitch), 0, count - 1)
            const centre = -span + (k + 0.5) * pitch
            const u = face.across - centre
            const half = 0.03
            const body = Math.max(Math.abs(u) - half, Math.abs(z - (mid - 0.01)) - 0.045)
            const head = Math.hypot(u, Math.max(0, z - (mid + 0.035))) - half
            return Math.min(body, Math.max(head, mid + 0.035 - z - 0.0001))
        }
        case 'stucco': {
            const count = front ? 3 : 2
            const pitch = (2 * span) / count
            const k = clamp(Math.floor((face.across + span) / pitch), 0, count - 1)
            const centre = -span + (k + 0.5) * pitch
            return Math.max(Math.abs(face.across - centre) - 0.034, Math.abs(z - mid) - 0.05)
        }
    }
}

function awning(p: Vec): Hit {
    // Out from the front wall, sloping down from the fascia over the shop window.
    const out = -(p.y + HALF_D)
    const z0 = SHOP - 0.03
    const along = Math.max(0, Math.min(1, out / 0.075))
    const surface = z0 - along * 0.04
    const sheet = Math.max(Math.abs(p.z - surface) - 0.005, -out, out - 0.075)
    const span = Math.abs(p.x + 0.03) - 0.2
    // The valance hangs at its front edge.
    const valance = Math.max(
        Math.abs(out - 0.075) - 0.004,
        Math.abs(p.x + 0.03) - 0.2,
        p.z - (z0 - 0.04),
        z0 - 0.065 - p.z
    )
    return hit(Math.min(Math.max(sheet, span), valance), S.awning)
}

function roofExtras(p: Vec, style: Style, top: number, height: number): Hit {
    const base = top + 0.025
    const plant = clutter(p, base, style.front === 'deco' ? 0 : 1)
    const own = roofFeature(p, style, base, height)
    return nearer(plant, own)
}

// An air conditioner and a vent pipe, which every roof but the garden's has.
function clutter(p: Vec, base: number, count: number): Hit {
    if (count === 0) return hit(Infinity, S.metal)
    const unit = block(p, -0.2, -0.13, -0.13, -0.07, base, base + 0.035, 0.004)
    const fan = roundCylinder(
        { x: p.x + 0.165, y: p.y + 0.1, z: p.z },
        0.018,
        base + 0.03,
        base + 0.038,
        0.002
    )
    const vent = roundCylinder(
        { x: p.x + 0.17, y: p.y - 0.11, z: p.z },
        0.009,
        base,
        base + 0.04,
        0.003
    )
    return hit(Math.min(unit, fan, vent), S.metal)
}

function roofFeature(p: Vec, style: Style, base: number, height: number): Hit {
    switch (style.front) {
        case 'brick': {
            if (height < 2)
                return hit(block(p, 0.06, 0.16, 0.02, 0.13, base, base + 0.06, 0.004), S.trim)
            // A timber water tank on legs.
            const tank = roundCylinder(
                { x: p.x - 0.12, y: p.y - 0.06, z: p.z },
                0.06,
                base + 0.07,
                base + 0.17,
                0.006
            )
            const cone = Math.max(
                Math.hypot(p.x - 0.12, p.y - 0.06) * 0.8 + (p.z - (base + 0.215)) * 0.9,
                base + 0.165 - p.z
            )
            let legs = Infinity
            for (const [dx, dy] of [
                [-0.04, -0.04],
                [0.04, -0.04],
                [-0.04, 0.04],
                [0.04, 0.04]
            ]) {
                legs = Math.min(
                    legs,
                    block(
                        p,
                        0.12 + dx - 0.006,
                        0.12 + dx + 0.006,
                        0.06 + dy - 0.006,
                        0.06 + dy + 0.006,
                        base,
                        base + 0.075
                    )
                )
            }
            return nearer(hit(Math.min(tank, cone), S.timber), hit(legs, S.metal))
        }
        case 'stucco':
            return hit(block(p, 0.04, 0.17, 0.0, 0.14, base, base + 0.075, 0.004), S.wall)
        case 'glazed': {
            // Solar panels in rows, tilted to the sky.
            let panels = Infinity
            for (const row of [-0.1, 0.0, 0.1]) {
                const y = p.y - row
                const z = p.z - (base + 0.025) - y * 0.35
                panels = Math.min(
                    panels,
                    Math.max(Math.abs(p.x) - 0.19, Math.abs(y) - 0.035, Math.abs(z) - 0.004)
                )
            }
            return hit(panels, S.glass)
        }
        case 'deco': {
            // Planters and shrubs round a roof garden.
            const planter = block(p, -0.2, 0.2, -0.14, 0.14, base, base + 0.03, 0.006)
            const hollow = block(p, -0.18, 0.18, -0.12, 0.12, base + 0.01, base + 0.05)
            let shrubs = Infinity
            for (const [x, y, r] of [
                [-0.13, 0.08, 0.05],
                [0.0, 0.1, 0.045],
                [0.12, 0.07, 0.05],
                [0.13, -0.08, 0.04],
                [-0.12, -0.08, 0.042]
            ]) {
                shrubs = Math.min(shrubs, sphere(p, { x, y, z: base + 0.04 }, r))
            }
            return nearer(hit(Math.max(planter, -hollow), S.plinth), hit(shrubs, S.leaf))
        }
    }
}

function buildingField(color: HouseColor, height: number): Field {
    const style = STYLES[color]
    const top = buildingTop(height)
    const corner = style.corner
    return (p) => {
        // Far off, the bounding box is near enough.
        const bound = slab(p, HALF_W + 0.1, HALF_D + 0.12, 0, 0, top + 0.3)
        if (bound > 0.05) return hit(bound, S.wall)
        let result = hit(slab(p, HALF_W, HALF_D, corner, 0, top), S.wall)
        // The plinth along the foot.
        result = nearer(
            result,
            hit(slab(p, HALF_W + 0.006, HALF_D + 0.006, corner + 0.006, 0, 0.022), S.plinth)
        )
        // A ledge at every floor and a cornice at the top, standing out from the walls.
        for (let floor = 1; floor < height; floor++) {
            const z = SHOP + (floor - 1) * STOREY
            result = nearer(
                result,
                hit(
                    slab(
                        p,
                        HALF_W + 0.014,
                        HALF_D + 0.014,
                        corner + 0.014,
                        z - LEDGE / 2,
                        z + LEDGE / 2
                    ),
                    S.trim
                )
            )
        }
        // The shop's fascia, and the cornice and parapet.
        result = nearer(
            result,
            hit(
                slab(p, HALF_W + 0.01, HALF_D + 0.01, corner + 0.01, SHOP - 0.03, SHOP - 0.004),
                S.trim
            )
        )
        const cornice = slab(p, HALF_W + 0.02, HALF_D + 0.02, corner + 0.02, top, top + 0.022)
        const parapet = Math.max(
            slab(p, HALF_W + 0.006, HALF_D + 0.006, corner + 0.006, top + 0.022, top + 0.05),
            -slab(
                p,
                HALF_W - 0.022,
                HALF_D - 0.022,
                Math.max(0, corner - 0.022),
                top + 0.02,
                top + 0.2
            )
        )
        result = nearer(result, hit(Math.min(cornice, parapet), S.trim))
        result = nearer(
            result,
            hit(
                slab(p, HALF_W - 0.02, HALF_D - 0.02, Math.max(0, corner - 0.02), top, top + 0.025),
                S.roof
            )
        )
        // Windows cut into the walls.
        for (const [k, face] of faces(p).entries()) {
            if (face.into > RECESS + 0.02 || face.into < -0.03) continue
            const front = k === 0
            let cut: number
            let pane: boolean
            if (p.z < SHOP - 0.03) {
                if (front) {
                    // The shop window and its door.
                    const shopWindow = Math.max(
                        Math.abs(face.across + 0.05) - 0.15,
                        Math.abs(p.z - 0.105) - 0.065
                    )
                    const door = Math.max(
                        Math.abs(face.across - 0.17) - 0.035,
                        Math.abs(p.z - 0.09) - 0.09
                    )
                    cut = Math.min(shopWindow, door)
                    pane = shopWindow < door
                } else {
                    cut = windowCut(style, face, p.z, 0.03, SHOP - 0.04, false)
                    pane = true
                }
            } else {
                const storey = clamp(Math.floor((p.z - SHOP) / STOREY), 0, height - 2)
                const z0 = SHOP + storey * STOREY + 0.01
                cut = windowCut(style, face, p.z, z0, z0 + STOREY - 0.02, front)
                pane = true
            }
            const carve = Math.max(cut, face.into - RECESS, -face.into - 0.02)
            if (-carve > result.distance) {
                const inner = face.into > RECESS * 0.6
                const isDoor = front && p.z < SHOP - 0.03 && !pane
                result = hit(-carve, inner ? (isDoor ? S.door : S.glass) : S.trim)
            }
            // Mullions across the glazed bands.
            if ((style.front === 'glazed' || style.front === 'deco') && p.z >= SHOP) {
                const pitch = 0.065
                const u = (((face.across % pitch) + pitch * 1.5) % pitch) - pitch / 2
                const mullion = Math.max(
                    Math.abs(u) - 0.004,
                    cut,
                    face.into - RECESS + 0.002,
                    -face.into - 0.002
                )
                result = nearer(result, hit(mullion, S.trim))
            }
        }
        // Balconies before the middle windows of the stucco walk-up.
        if (style.front === 'stucco') {
            for (let floor = 1; floor < height; floor++) {
                const z = SHOP + (floor - 1) * STOREY + 0.012
                const deck = block(
                    p,
                    -0.07,
                    0.07,
                    -HALF_D - 0.055,
                    -HALF_D,
                    z - 0.006,
                    z + 0.006,
                    0.002
                )
                const rail = Math.max(
                    block(p, -0.07, 0.07, -HALF_D - 0.055, -HALF_D, z, z + 0.055, 0.001),
                    -block(p, -0.064, 0.064, -HALF_D - 0.049, -HALF_D + 0.01, z - 0.01, z + 0.07)
                )
                result = nearer(result, nearer(hit(deck, S.trim), hit(rail, S.metal)))
            }
        }
        result = nearer(result, awning(p))
        return nearer(result, roofExtras(p, style, top, height))
    }
}

const grain = fractal3(noise3(83), 3)

function buildingTexture(color: HouseColor): Texture {
    const style = STYLES[color]
    return (material, p, n) => {
        switch (material) {
            case S.wall: {
                if (Math.abs(n.z) > 0.5) return undefined
                const across = Math.abs(n.y) > Math.abs(n.x) ? p.x : p.y
                if (style.front === 'brick') {
                    const row = Math.floor(p.z / 0.0105)
                    const course = (p.z / 0.0105) % 1
                    const offset = (row % 2) * 0.5
                    const along = across / 0.026 + offset
                    const joint = course < 0.16 || along - Math.floor(along) < 0.07
                    return {
                        shade: joint ? 1.35 : 0.82 + 0.3 * random(7, row, Math.floor(along))
                    }
                }
                if (style.front === 'glazed') {
                    const panel = (across / 0.065) % 1
                    return {
                        shade:
                            Math.abs(panel) < 0.03
                                ? 0.8
                                : 0.95 + 0.06 * grain(p.x * 40, p.y * 40, p.z * 40)
                    }
                }
                // Render, a little uneven.
                return { shade: 0.93 + 0.12 * grain(p.x * 60, p.y * 60, p.z * 60) }
            }
            case S.roof:
                return { shade: 0.8 + 0.3 * grain(p.x * 90, p.y * 90, 0) }
            case S.awning: {
                if (style.front === 'brick' && p.z > SHOP) {
                    // The tank's staves.
                    const angle = Math.atan2(p.y - 0.06, p.x - 0.12)
                    return {
                        shade:
                            (angle * 12) % 1 < 0.15
                                ? 0.75
                                : 0.95 + 0.1 * grain(p.x * 30, p.y * 30, p.z * 200)
                    }
                }
                const stripe = Math.floor((p.x + 0.4) / 0.04) % 2 === 0
                return {
                    albedo: stripe ? linear(style.awning) : linear(style.stripe),
                    shade: 0.95 + 0.08 * smoothstep(0, 1, grain(p.x * 50, p.y * 50, p.z * 50))
                }
            }
            case S.leaf:
                return leafDetail(p, n)
            default:
                return undefined
        }
    }
}

export function drawBuilding(
    color: HouseColor,
    height: number,
    projection: Projection,
    pixels: number,
    supersample?: number
): Raster {
    const top = buildingTop(height) + (STYLES[color].front === 'brick' && height >= 2 ? 0.25 : 0.12)
    const reach = 0.38
    return renderSdf({
        field: buildingField(color, height),
        materials: materials(STYLES[color]),
        texture: buildingTexture(color),
        projection,
        region: lookRegion(projection, DAYLIGHT, reach, top),
        pixels,
        top,
        reach,
        lighting: DAYLIGHT,
        supersample
    })
}
