// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
import { clamp, dot, normalize, srgb, type Raster, type Rgb, type Vec } from './noise.js'

// Plan units are space widths: x to the right, y away from the near side of the table, z up.
export type Plane = { n: Vec; d: number }
export type Surface = { color: Rgb; shine?: number }
export type SurfaceAt = { p: Vec; n: Vec; face: number }
export type Paint = (at: SurfaceAt) => Surface

export type Solid =
    | { kind: 'convex'; planes: Plane[]; paint: Paint; bumps?: (p: Vec, n: Vec) => Vec }
    | { kind: 'sphere'; c: Vec; r: number; paint: Paint; bumps?: (p: Vec, n: Vec) => Vec }

// How the board is seen: a plan point's distance away shows at `depth` of its width, and a height
// at `rise`. Seen from the table's edge these are the view's tilt and √(1 − tilt²); the straight-
// down view draws standing things a little from the front, so their height shows.
export type Projection = { depth: number; rise: number }

type Hit = { t: number; n: Vec; face: number; solid: Solid }

const EPSILON = 1e-7

export const vec = (x: number, y: number, z: number): Vec => ({ x, y, z })
const plus = (a: Vec, b: Vec, by = 1): Vec => ({
    x: a.x + b.x * by,
    y: a.y + b.y * by,
    z: a.z + b.z * by
})

function hitConvex(
    planes: readonly Plane[],
    o: Vec,
    dir: Vec
): { t: number; face: number } | undefined {
    let near = -Infinity
    let far = Infinity
    let face = -1
    for (let k = 0; k < planes.length; k++) {
        const { n, d } = planes[k]
        const denominator = dot(n, dir)
        const distance = d - dot(n, o)
        if (Math.abs(denominator) < EPSILON) {
            if (distance < 0) return undefined
            continue
        }
        const t = distance / denominator
        if (denominator < 0) {
            if (t > near) {
                near = t
                face = k
            }
        } else if (t < far) {
            far = t
        }
        if (near > far) return undefined
    }
    if (face < 0 || near <= 0) return undefined
    return { t: near, face }
}

function hitSphere(c: Vec, r: number, o: Vec, dir: Vec): number | undefined {
    const oc = plus(o, c, -1)
    const b = dot(oc, dir)
    const q = dot(oc, oc) - r * r
    const h = b * b - q
    if (h < 0) return undefined
    const t = -b - Math.sqrt(h)
    return t > 0 ? t : undefined
}

export class Scene {
    constructor(readonly solids: readonly Solid[]) {}

    hit(o: Vec, dir: Vec, limit = Infinity): Hit | undefined {
        let best: Hit | undefined
        for (const solid of this.solids) {
            if (solid.kind === 'convex') {
                const found = hitConvex(solid.planes, o, dir)
                if (found && found.t < limit && (!best || found.t < best.t)) {
                    best = { t: found.t, n: solid.planes[found.face].n, face: found.face, solid }
                }
            } else {
                const t = hitSphere(solid.c, solid.r, o, dir)
                if (t !== undefined && t < limit && (!best || t < best.t)) {
                    const p = plus(o, dir, t)
                    best = { t, n: normalize(plus(p, solid.c, -1)), face: 0, solid }
                }
            }
        }
        return best
    }

    blocked(o: Vec, dir: Vec, limit = Infinity): boolean {
        return this.hit(o, dir, limit) !== undefined
    }
}

// Each face's plane, outward, for an upright box.
export function box(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number
): Plane[] {
    return [
        { n: vec(1, 0, 0), d: x1 },
        { n: vec(-1, 0, 0), d: -x0 },
        { n: vec(0, 1, 0), d: y1 },
        { n: vec(0, -1, 0), d: -y0 },
        { n: vec(0, 0, 1), d: z1 },
        { n: vec(0, 0, -1), d: -z0 }
    ]
}

export const BOX_FACE = { east: 0, west: 1, north: 2, south: 3, top: 4, bottom: 5 } as const

// A gabled roof over x0–x1 × y0–y1 from its eaves at z0 to its ridge at z1, the ridge running
// along x, or along y when `alongY`. Faces: the two slopes (0 the near or west one), the two gable
// ends, the underside.
export function gable(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    alongY = false
): Plane[] {
    const rise = z1 - z0
    if (alongY) {
        const half = (x1 - x0) / 2
        const west = normalize(vec(-rise, 0, half))
        const east = normalize(vec(rise, 0, half))
        return [
            { n: west, d: dot(west, vec(x0, 0, z0)) },
            { n: east, d: dot(east, vec(x1, 0, z0)) },
            { n: vec(0, -1, 0), d: -y0 },
            { n: vec(0, 1, 0), d: y1 },
            { n: vec(0, 0, -1), d: -z0 }
        ]
    }
    const half = (y1 - y0) / 2
    const south = normalize(vec(0, -rise, half))
    const north = normalize(vec(0, rise, half))
    return [
        { n: south, d: dot(south, vec(0, y0, z0)) },
        { n: north, d: dot(north, vec(0, y1, z0)) },
        { n: vec(-1, 0, 0), d: -x0 },
        { n: vec(1, 0, 0), d: x1 },
        { n: vec(0, 0, -1), d: -z0 }
    ]
}

export type Lighting = {
    sun: Vec
    sunColor: Rgb
    sky: Rgb
    // Darkness of a shadow on the board, and of the board where things crowd it.
    shadow: number
    contact: number
}

// Light from the left and from the near side, so the fronts the table's edge looks at are lit.
export const LIGHTING: Lighting = {
    sun: normalize(vec(-0.55, -0.42, 0.72)),
    sunColor: [1.0, 0.96, 0.88],
    sky: [0.52, 0.58, 0.68],
    shadow: 0.42,
    contact: 0.3
}

const AO_DIRECTIONS: readonly Vec[] = Array.from({ length: 10 }, (_, k) => {
    const angle = (k * 2 * Math.PI) / 10 + 0.3
    const up = k % 2 === 0 ? 0.35 : 0.75
    return normalize(vec(Math.cos(angle), Math.sin(angle), up))
})
const AO_REACH = 0.12

function occlusion(scene: Scene, p: Vec, n: Vec): number {
    let shut = 0
    let total = 0
    for (const direction of AO_DIRECTIONS) {
        // Turned into the surface's hemisphere.
        const facing = dot(direction, n)
        const d = facing >= 0 ? direction : plus(direction, n, -2 * facing)
        const weight = Math.abs(dot(d, n))
        total += weight
        const hit = scene.hit(plus(p, n, 1e-4), d, AO_REACH)
        if (hit) shut += weight * (1 - hit.t / AO_REACH)
    }
    return total === 0 ? 0 : shut / total
}

// The solids made `by` times as large about the plan's origin; their paint and bumps still see
// the points they were drawn for, so patterns keep their size relative to the solid.
export function scaled(solids: readonly Solid[], by: number): Solid[] {
    const back = (p: Vec): Vec => vec(p.x / by, p.y / by, p.z / by)
    return solids.map((solid) => {
        const paint: Paint = (at) => solid.paint({ ...at, p: back(at.p) })
        const bumps = solid.bumps
            ? (p: Vec, n: Vec) => (solid.bumps as (p: Vec, n: Vec) => Vec)(back(p), n)
            : undefined
        if (solid.kind === 'sphere') {
            return {
                ...solid,
                c: vec(solid.c.x * by, solid.c.y * by, solid.c.z * by),
                r: solid.r * by,
                paint,
                bumps
            }
        }
        return {
            ...solid,
            planes: solid.planes.map(({ n, d }) => ({ n, d: d * by })),
            paint,
            bumps
        }
    })
}

export type LookBox = { left: number; top: number; right: number; bottom: number }

// Renders the scene, standing on the plan's origin, over `box` (in space widths on screen from the
// origin, y down), with `pixels` to a space width. Pixels the scene misses carry its shadow on the
// board, as black at the shadow's strength.
export function renderLook(
    scene: Scene,
    projection: Projection,
    region: LookBox,
    pixels: number,
    supersample = 3,
    lighting: Lighting = LIGHTING
): Raster {
    const width = Math.ceil((region.right - region.left) * pixels)
    const height = Math.ceil((region.bottom - region.top) * pixels)
    const dir = normalize(vec(0, projection.rise, -projection.depth))
    const rgba = new Uint8ClampedArray(width * height * 4)
    const sun = lighting.sun
    for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
            let r = 0
            let g = 0
            let b = 0
            let a = 0
            for (let sj = 0; sj < supersample; sj++) {
                for (let si = 0; si < supersample; si++) {
                    const sx = region.left + (i + (si + 0.5) / supersample) / pixels
                    const sy = region.top + (j + (sj + 0.5) / supersample) / pixels
                    // The point on the board drawn here, then back along the view.
                    const ground = vec(sx, -sy / projection.depth, 0)
                    const o = plus(ground, dir, -8)
                    const hit = scene.hit(o, dir)
                    if (hit) {
                        const p = plus(o, dir, hit.t)
                        const n = hit.solid.bumps ? hit.solid.bumps(p, hit.n) : hit.n
                        const surface = hit.solid.paint({ p, n, face: hit.face })
                        const lit = scene.blocked(plus(p, hit.n, 1e-4), sun)
                            ? 0
                            : Math.max(0, dot(n, sun))
                        const ao = occlusion(scene, p, hit.n)
                        const ambient = (0.55 + 0.45 * n.z) * (1 - 0.7 * ao)
                        const color: Rgb = [0, 1, 2].map(
                            (c) =>
                                surface.color[c] *
                                (lighting.sky[c] * ambient * 0.62 +
                                    lighting.sunColor[c] * lit * 0.9)
                        ) as Rgb
                        if (surface.shine && lit > 0) {
                            const half = normalize(plus(sun, dir, -1))
                            const glint = surface.shine * Math.max(0, dot(n, half)) ** 40
                            color[0] += glint
                            color[1] += glint
                            color[2] += glint
                        }
                        r += srgb(color[0])
                        g += srgb(color[1])
                        b += srgb(color[2])
                        a += 1
                    } else {
                        const t = -o.z / dir.z
                        const p = plus(o, dir, t)
                        const up = vec(0, 0, 1)
                        const dark =
                            (scene.blocked(plus(p, up, 1e-4), sun) ? lighting.shadow : 0) +
                            lighting.contact * occlusion(scene, p, up)
                        const shade = clamp(dark, 0, 0.85)
                        // Premultiplied: the shadow is a cool near-black.
                        r += shade * 0.04
                        g += shade * 0.05
                        b += shade * 0.08
                        a += shade
                    }
                }
            }
            const samples = supersample * supersample
            const at = (j * width + i) * 4
            const alpha = a / samples
            if (alpha > 0) {
                rgba[at] = (r / samples / alpha) * 255
                rgba[at + 1] = (g / samples / alpha) * 255
                rgba[at + 2] = (b / samples / alpha) * 255
            }
            rgba[at + 3] = alpha * 255
        }
    }
    return {
        width,
        height,
        rgba,
        anchorX: -region.left * pixels,
        anchorY: -region.top * pixels
    }
}
