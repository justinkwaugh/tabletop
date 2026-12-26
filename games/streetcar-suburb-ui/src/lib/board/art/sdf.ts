// Only the /looks page runs this; the game shows the images it saved (`pnpm run render-looks`).
//
// Each pixel's view ray is marched through a signed distance field. Plan units are space widths: x
// to the right, y away from the near side of the table, z up. A view sees a point at
// (x, −y·depth − z·rise) on screen, as board/view.ts places things.
import { clamp, dot, normalize, srgb, type Raster, type Rgb, type Vec } from './noise.js'

export type Material = {
    albedo: Rgb
    // A tight highlight and a broad sheen, as moulded plastic or varnish shows them.
    specular: number
    shininess: number
    sheen: number
    // The sky mirrored at grazing angles, and straight on.
    reflect: number
    mirror?: number
}

export type Hit = { distance: number; material: number }
export type Field = (p: Vec) => Hit

// What a surface's texture changes where a ray meets it.
export type Detail = { albedo?: Rgb; normal?: Vec; shade?: number }
export type Texture = (material: number, p: Vec, n: Vec) => Detail | undefined

export type Projection = { depth: number; rise: number }
// In space widths on screen from the plan's origin, y down.
export type LookBox = { left: number; top: number; right: number; bottom: number }

export type Lighting = {
    sun: Vec
    sunColor: Rgb
    // Hemisphere light: the sky above, the ground's bounce below.
    sky: Rgb
    bounce: Rgb
    // Light from the viewer's side of the room, which keeps a near face close to its top.
    fill: number
    // Higher is a sharper shadow edge.
    penumbra: number
    // Darkness of a cast shadow on the board, and of the board where a piece crowds it.
    shadow: number
    contact: number
    horizon: Rgb
    zenith: Rgb
    // A lamp this far off, rather than the sun, shades a flat top across as a room's light does.
    lampDistance?: number
    exposure: number
}

// A lamp over a table, for the abstract set: softer, with more fill.
export const LAMPLIGHT: Lighting = {
    sun: normalize({ x: -0.55, y: 0.12, z: 0.83 }),
    sunColor: [1.0, 0.97, 0.9],
    sky: [0.4, 0.42, 0.46],
    bounce: [0.16, 0.15, 0.13],
    fill: 0.3,
    penumbra: 9,
    shadow: 0.42,
    contact: 0.45,
    horizon: [0.85, 0.85, 0.84],
    zenith: [0.55, 0.56, 0.6],
    lampDistance: 2.2,
    exposure: 0.9
}

const add = (a: Vec, b: Vec, by = 1): Vec => ({
    x: a.x + b.x * by,
    y: a.y + b.y * by,
    z: a.z + b.z * by
})

// How far off the solid the board still darkens a little where it crowds it (`occlusion`).
const CROWD = 0.065

// Where the solid and its shadow show on screen, for a solid `reach` round its base in plan and
// `top` high.
export function lookRegion(
    projection: Projection,
    lighting: Lighting,
    reach: number,
    top: number
): LookBox {
    const run = top / lighting.sun.z
    // The shadow's edge softens over this much more of the board, where the solid's top casts it.
    const soft = run / lighting.penumbra / lighting.sun.z
    // How far past the solid's foot the shadow falls in a direction the light goes, if it does.
    const past = (along: number) => (along > 0 ? along * run + soft : 0)
    const far = reach + past(-lighting.sun.y)
    return {
        left: -reach - past(lighting.sun.x) - CROWD,
        right: reach + past(-lighting.sun.x) + CROWD,
        top:
            -Math.max(reach * projection.depth + top * projection.rise, far * projection.depth) -
            CROWD,
        bottom: (reach + past(lighting.sun.y)) * projection.depth + CROWD
    }
}

export type SdfRender = {
    field: Field
    materials: readonly Material[]
    texture?: Texture
    projection: Projection
    region: LookBox
    pixels: number
    // The highest point of the solid, and how far it reaches from the origin in plan.
    top: number
    reach: number
    lighting: Lighting
    supersample?: number
    // The solid alone, or the shadow it casts on the board alone, for a look whose solid moves
    // off its shadow; both when left out.
    layer?: LookLayer
}

export type LookLayer = 'piece' | 'shadow'

function normalAt(field: Field, p: Vec): Vec {
    const e = 0.0008
    const d = (x: number, y: number, z: number) => field({ x, y, z }).distance
    return normalize({
        x: d(p.x + e, p.y, p.z) - d(p.x - e, p.y, p.z),
        y: d(p.x, p.y + e, p.z) - d(p.x, p.y - e, p.z),
        z: d(p.x, p.y, p.z + e) - d(p.x, p.y, p.z - e)
    })
}

// A pass `h` wide at `t` along lets through `penumbra · h / t` of the light.
function softShadow(field: Field, p: Vec, light: Vec, lighting: Lighting, top: number): number {
    // Inigo Quilez's improved soft shadow: each step's estimate is taken at the nearest point the
    // ray passes, from two samples, so a soft penumbra does not step into bands.
    let open = 1
    let t = 0.004
    let previous = 1e10
    for (let i = 0; i < 120 && t < 2; i++) {
        const q = add(p, light, t)
        if (q.z > top + 0.02) break
        const h = field(q).distance
        if (h < 0.0003) return 0
        const y = (h * h) / (2 * previous)
        const d = Math.sqrt(Math.max(0, h * h - y * y))
        open = Math.min(open, (lighting.penumbra * d) / Math.max(0.0001, t - y))
        previous = h
        t += clamp(h, 0.002, 0.03)
    }
    const s = clamp(open)
    return s * s * (3 - 2 * s)
}

function occlusion(field: Field, p: Vec, n: Vec): number {
    let hidden = 0
    let weight = 1
    for (let i = 1; i <= 5; i++) {
        const step = 0.012 * i
        const q = add(p, n, step)
        const d = Math.min(field(q).distance, q.z + 0.002)
        hidden += Math.max(0, step - d) * weight
        weight *= 0.7
    }
    return clamp(1 - hidden * 9)
}

function skyAt(lighting: Lighting, direction: Vec): Rgb {
    const up = clamp(direction.z * 0.5 + 0.5)
    const { horizon, zenith, bounce } = lighting
    if (direction.z < 0) {
        const down = clamp(-direction.z)
        return [
            horizon[0] + (bounce[0] * 2 - horizon[0]) * down,
            horizon[1] + (bounce[1] * 2 - horizon[1]) * down,
            horizon[2] + (bounce[2] * 2 - horizon[2]) * down
        ]
    }
    return [
        horizon[0] + (zenith[0] - horizon[0]) * up,
        horizon[1] + (zenith[1] - horizon[1]) * up,
        horizon[2] + (zenith[2] - horizon[2]) * up
    ]
}

function shade(render: SdfRender, p: Vec, material: number, view: Vec): Rgb {
    const { field, lighting } = render
    const geometric = normalAt(field, p)
    const detail = render.texture?.(material, p, geometric)
    const n = detail?.normal ?? geometric
    const base = render.materials[material]
    const albedo = detail?.albedo ?? base.albedo
    const sun =
        lighting.lampDistance === undefined
            ? lighting.sun
            : normalize(add(scale3(lighting.sun, lighting.lampDistance), p, -1))
    const lit = softShadow(field, add(p, geometric, 0.0015), sun, lighting, render.top)
    const ao = occlusion(field, p, geometric) * (detail?.shade ?? 1)
    const diffuse = Math.max(0, dot(n, sun)) * lit
    const toViewer = { x: -view.x, y: -view.y, z: -view.z }
    const facing = Math.max(0, dot(n, toViewer))
    const hemi = 0.5 + 0.5 * n.z
    const half = normalize(add(sun, toViewer))
    const nh = Math.max(0, dot(n, half))
    const gloss = (nh ** base.shininess * base.specular + nh ** 8 * base.sheen) * lit
    const f0 = base.mirror ?? 0.06
    const fresnel = base.reflect * (f0 + (1 - f0) * (1 - facing) ** 5)
    const mirrored = add(view, n, -2 * dot(n, view))
    const sky = skyAt(lighting, mirrored)
    const channel = (c: number) =>
        albedo[c] *
            (lighting.sunColor[c] * diffuse +
                (lighting.sky[c] * hemi + lighting.bounce[c] * (1 - hemi)) * ao +
                lighting.fill * facing * ao) +
        lighting.sunColor[c] * gloss +
        sky[c] * fresnel * ao
    return [channel(0), channel(1), channel(2)]
}

const scale3 = (v: Vec, by: number): Vec => ({ x: v.x * by, y: v.y * by, z: v.z * by })

// A filmic curve: highlights roll off rather than clip, so a lit white top keeps its shading.
function filmic(c: number, exposure: number): number {
    const x = c * exposure
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))
}

// Renders the solid standing on the plan's origin. Pixels it misses carry its shadow on the board,
// as a cool near-black at the shadow's strength. The shadow alone is the board's darkening
// everywhere, under the solid too, as it shows while the solid is lifted off it.
export function renderSdf(render: SdfRender): Raster {
    const { field, projection, region, pixels, lighting } = render
    const supersample = render.supersample ?? 3
    const width = Math.ceil((region.right - region.left) * pixels)
    const height = Math.ceil((region.bottom - region.top) * pixels)
    const view = normalize({ x: 0, y: projection.rise, z: -projection.depth })
    const start = (render.top + 0.03) / -view.z
    const rgba = new Uint8ClampedArray(width * height * 4)
    const up = { x: 0, y: 0, z: 1 }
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
                    const ground = { x: sx, y: -sy / projection.depth, z: 0 }
                    const o = add(ground, view, -start)
                    let t = 0
                    let found: Hit | undefined
                    let p = o
                    // Far from the solid in plan, the ray reaches the board without meeting it.
                    const near =
                        Math.abs(o.x) < render.reach + 0.05 ||
                        Math.abs(ground.x) < render.reach + 0.05
                    const marching = near && render.layer !== 'shadow'
                    for (let step = 0; marching && step < 200; step++) {
                        p = add(o, view, t)
                        if (p.z < 0) break
                        const hit = field(p)
                        if (hit.distance < 0.0004) {
                            found = hit
                            break
                        }
                        t += Math.max(hit.distance * 0.9, 0.0005)
                        if (t > start * 1.5) break
                    }
                    if (found) {
                        const color = shade(render, p, found.material, view)
                        r += srgb(filmic(color[0], lighting.exposure))
                        g += srgb(filmic(color[1], lighting.exposure))
                        b += srgb(filmic(color[2], lighting.exposure))
                        a += 1
                        continue
                    }
                    if (render.layer === 'piece') continue
                    const at = { x: ground.x, y: ground.y, z: 0.0005 }
                    const cast = 1 - softShadow(field, at, lighting.sun, lighting, render.top)
                    const crowd = 1 - occlusion(field, at, up)
                    const dark = clamp(
                        1 - (1 - lighting.shadow * cast) * (1 - lighting.contact * crowd),
                        0,
                        0.85
                    )
                    // Premultiplied: the shadow is a cool near-black.
                    r += dark * 0.05
                    g += dark * 0.06
                    b += dark * 0.09
                    a += dark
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

// Distance helpers. Each takes the point already moved into the shape's own frame.

export function roundBox(p: Vec, half: Vec, radius: number): number {
    const qx = Math.abs(p.x) - half.x + radius
    const qy = Math.abs(p.y) - half.y + radius
    const qz = Math.abs(p.z) - half.z + radius
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0))
    return outside + Math.min(Math.max(qx, qy, qz), 0) - radius
}

// A box standing on z0, its corners rounded by `radius`.
export function block(
    p: Vec,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    radius = 0
): number {
    return roundBox(
        { x: p.x - (x0 + x1) / 2, y: p.y - (y0 + y1) / 2, z: p.z - (z0 + z1) / 2 },
        { x: (x1 - x0) / 2, y: (y1 - y0) / 2, z: (z1 - z0) / 2 },
        radius
    )
}

// An upright cylinder from z0 to z1, its top and bottom edges rounded by `edge`.
export function roundCylinder(
    p: Vec,
    radius: number,
    z0: number,
    z1: number,
    edge: number
): number {
    const dr = Math.hypot(p.x, p.y) - radius + edge
    const dz = Math.abs(p.z - (z0 + z1) / 2) - (z1 - z0) / 2 + edge
    return Math.min(Math.max(dr, dz), 0) + Math.hypot(Math.max(dr, 0), Math.max(dz, 0)) - edge
}

export function sphere(p: Vec, c: Vec, r: number): number {
    return Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) - r
}

// A gabled roof over x0–x1 × y0–y1 from its eaves at z0 to its ridge at z1, the ridge along x (or y
// when `alongY`), its slab `thickness` thick.
export function gableRoof(
    p: Vec,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    thickness: number,
    alongY = false
): number {
    const across = alongY ? p.x - (x0 + x1) / 2 : p.y - (y0 + y1) / 2
    const half = alongY ? (x1 - x0) / 2 : (y1 - y0) / 2
    const along = alongY
        ? Math.abs(p.y - (y0 + y1) / 2) - (y1 - y0) / 2
        : Math.abs(p.x - (x0 + x1) / 2) - (x1 - x0) / 2
    const rise = z1 - z0
    const length = Math.hypot(rise, half)
    // Distance above the roof's upper slope, and below its lower one.
    const slope = ((p.z - z0) * half + Math.abs(across) * rise - rise * half) / length
    const under = -slope - thickness
    return Math.max(slope, under, along, Math.abs(across) - half, z0 - thickness - p.z)
}

// The solid under a gabled roof: a wall's gable end, from z0 up to the slopes.
export function gableEnd(
    p: Vec,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    alongY = false
): number {
    const across = alongY ? p.x - (x0 + x1) / 2 : p.y - (y0 + y1) / 2
    const half = alongY ? (x1 - x0) / 2 : (y1 - y0) / 2
    const along = alongY
        ? Math.abs(p.y - (y0 + y1) / 2) - (y1 - y0) / 2
        : Math.abs(p.x - (x0 + x1) / 2) - (x1 - x0) / 2
    const rise = z1 - z0
    const length = Math.hypot(rise, half)
    const slope = ((p.z - z0) * half + Math.abs(across) * rise - rise * half) / length
    return Math.max(slope, along, Math.abs(across) - half, z0 - p.z)
}

export function smoothMin(a: number, b: number, k: number): number {
    const h = clamp(0.5 + (0.5 * (b - a)) / k)
    return b + (a - b) * h - k * h * (1 - h)
}

// The nearer of two hits.
export function nearer(a: Hit, b: Hit): Hit {
    return a.distance <= b.distance ? a : b
}

export const hit = (distance: number, material: number): Hit => ({ distance, material })

// The point turned `angle` radians about the vertical through (cx, cy), the other way, so a shape
// drawn at the origin stands turned by `angle`.
export function turnedPoint(p: Vec, angle: number, cx = 0, cy = 0): Vec {
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const x = p.x - cx
    const y = p.y - cy
    return { x: c * x + s * y, y: -s * x + c * y, z: p.z }
}

// Distance in plan to a polyline's segments.
export function segmentsDistance(
    x: number,
    y: number,
    segments: readonly [number, number, number, number][]
): number {
    let best = Infinity
    for (const [ax, ay, bx, by] of segments) {
        const dx = bx - ax
        const dy = by - ay
        const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))
        best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy))
    }
    return best
}
