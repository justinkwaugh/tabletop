// The pieces, lit pixel by pixel: each pixel's view ray is marched through
// a signed distance field of the piece and shaded at the surface it meets. Only the /looks page
// runs this; `pnpm run render-looks` saves what it draws as the images the board shows.
//
// Piece space is in squares: x to the right on screen, y towards the viewer across the board, z
// up. A view at `tilt` sees a point at (x, y·tilt − z·rise) on screen, as board/view.ts places
// things, so the rays run along (0, −rise, −tilt).
import {
    add,
    clamp,
    dot,
    fractal3,
    linear,
    mix,
    noise3,
    normalize,
    rasterOf,
    scale,
    times,
    type Raster,
    type Rgb,
    type Vec
} from './noise.js'
import { SUN } from './light.js'

export type Material = {
    albedo: Rgb
    // Light let through to the shaded side, as ivory and marble do.
    wrap: number
    specular: number
    shininess: number
    // A share of the surroundings mirrored, strongest at grazing angles.
    reflect: number
    // A metal tints what it reflects with its own colour.
    metal: boolean
    // How much its colour is mottled.
    mottle: number
}

// What a field finds nearest at a point, and of what material; `blend`, where the surface shades
// from that material into another, `by` of the way there; and `relief`, a fine roughness standing
// that far off the surface, which shades it as though it were so shaped but casts no shadow and
// leaves its outline smooth, so that a shadow's soft edge does not fray over it.
export type Hit = {
    distance: number
    material: number
    blend?: { material: number; by: number }
    relief?: number
}
export type Field = (p: Vec) => Hit

const SKY: Rgb = linear('#c9d8e6')
const GROUND: Rgb = linear('#5a4a34')
const SUNLIGHT: Rgb = [1.05, 1.0, 0.92]

// --- Shapes -----------------------------------------------------------------------------------

export function smin(a: number, b: number, k: number): number {
    const h = clamp(0.5 + (0.5 * (b - a)) / k)
    return b + (a - b) * h - k * h * (1 - h)
}

export function torus(p: Vec, z: number, major: number, minor: number): number {
    return Math.hypot(Math.hypot(p.x, p.y) - major, p.z - z) - minor
}

export function sphere(p: Vec, c: Vec, r: number): number {
    return Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) - r
}

// A turned body: its radius at each height from a smooth curve through the given points.
export function lathe(points: readonly [number, number][]) {
    const SAMPLES = 400
    const bottom = points[0][1]
    const top = points[points.length - 1][1]
    const radii = new Float64Array(SAMPLES + 1)
    for (let s = 0; s <= SAMPLES; s++) {
        const z = bottom + ((top - bottom) * s) / SAMPLES
        let k = 0
        while (k < points.length - 2 && points[k + 1][1] < z) k++
        const p0 = points[Math.max(0, k - 1)]
        const p1 = points[k]
        const p2 = points[k + 1]
        const p3 = points[Math.min(points.length - 1, k + 2)]
        const t = clamp((z - p1[1]) / (p2[1] - p1[1] || 1))
        // Catmull-Rom through the radii, spaced by height.
        const t2 = t * t
        const t3 = t2 * t
        radii[s] =
            0.5 *
            (2 * p1[0] +
                (-p0[0] + p2[0]) * t +
                (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
                (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
    }
    const step = (top - bottom) / SAMPLES
    const radiusAt = (z: number) => {
        const f = clamp((z - bottom) / (top - bottom)) * SAMPLES
        const i = Math.min(SAMPLES - 1, Math.floor(f))
        return radii[i] + (radii[i + 1] - radii[i]) * (f - i)
    }
    return (p: Vec) => {
        const rho = Math.hypot(p.x, p.y)
        const r = radiusAt(p.z)
        const slope = (radiusAt(p.z + step) - radiusAt(p.z - step)) / (2 * step)
        const side = (rho - r) / Math.sqrt(1 + slope * slope)
        return Math.max(side, bottom - p.z, p.z - top)
    }
}

// --- Marching and shading -----------------------------------------------------------------------

export type Camera = {
    // From straight down (1) to level (0).
    tilt: number
}

function rayOf(camera: Camera, sx: number, sy: number, high: number) {
    const rise = Math.sqrt(1 - camera.tilt * camera.tilt)
    const direction = { x: 0, y: -rise, z: -camera.tilt }
    if (camera.tilt === 0) {
        return { origin: { x: sx, y: high, z: -sy }, direction }
    }
    const z = high
    return { origin: { x: sx, y: (sy + z * rise) / camera.tilt, z }, direction }
}

function normalAt(field: Field, p: Vec): Vec {
    const e = 0.0015
    const d = (x: number, y: number, z: number) => {
        const hit = field({ x, y, z })
        return hit.distance + (hit.relief ?? 0)
    }
    return normalize({
        x: d(p.x + e, p.y, p.z) - d(p.x - e, p.y, p.z),
        y: d(p.x, p.y + e, p.z) - d(p.x, p.y - e, p.z),
        z: d(p.x, p.y, p.z + e) - d(p.x, p.y, p.z - e)
    })
}

// A piece's reach round its base centre and its height: nothing of it lies beyond.
type Bounds = { radius: number; top: number }

// How lit a point is, softened by how near the ray towards the sun passes to the piece: a pass `h`
// wide at `t` along lets through `14 h / t` of the light. The ray strides on by the room the field
// gives it, and every dip in that measure along the way is then narrowed down between the strides
// either side of it: judged at the strides alone, a pass by a thin, far edge such as a wing's
// falls now near a stride and now between two, and its shadow comes out speckled or striped.
//
// The ray is followed only while it may yet meet the piece: once it has risen over it, or passed
// out beyond its reach going away. Further out a field gives only the distance to a bound drawn
// round its piece, which the ray would take for a near miss and darken by; just beyond the reach,
// where the field is still true, it is followed a little further, so that a pass by a tip at the
// very edge still tells.
function softShadow(field: Field, p: Vec, light: Vec, bounds: Bounds): number {
    const at = (t: number): Vec => ({
        x: p.x + light.x * t,
        y: p.y + light.y * t,
        z: p.z + light.z * t
    })
    const passing = (t: number) => (14 * field(at(t)).distance) / t
    let shade = 1
    let t = 0.01
    const strides: number[] = []
    const passes: number[] = []
    for (let i = 0; i < 28 && t < 1.6; i++) {
        const q = at(t)
        if (q.z < -0.001 || q.z > bounds.top) break
        const outside = Math.hypot(q.x, q.y) > bounds.radius + 0.05
        if (outside && q.x * light.x + q.y * light.y > 0) break
        const h = field(q).distance
        if (h < 0.0005) return 0
        strides.push(t)
        passes.push((14 * h) / t)
        shade = Math.min(shade, (14 * h) / t)
        t += clamp(h, 0.008, 0.1)
    }
    strides.push(t)
    for (let i = 0; i < passes.length; i++) {
        const dip =
            passes[i] < 3 &&
            (i === 0 || passes[i] <= passes[i - 1]) &&
            (i === passes.length - 1 || passes[i] <= passes[i + 1])
        if (!dip) continue
        let from = strides[Math.max(i - 1, 0)]
        let to = strides[i + 1]
        for (let k = 0; k < 8; k++) {
            const near = from + (to - from) / 3
            const far = to - (to - from) / 3
            const nearPass = passing(near)
            const farPass = passing(far)
            if (nearPass < farPass) to = far
            else from = near
            shade = Math.min(shade, nearPass, farPass)
        }
    }
    return clamp(shade)
}

function occlusion(field: Field, p: Vec, n: Vec): number {
    let hidden = 0
    let weight = 1
    for (let i = 1; i <= 5; i++) {
        const step = 0.018 * i
        const q = { x: p.x + n.x * step, y: p.y + n.y * step, z: p.z + n.z * step }
        // The table below darkens what lies near it too.
        const d = Math.min(field(q).distance, q.z)
        hidden += (step - d) * weight
        weight *= 0.6
    }
    return clamp(1 - hidden * 5)
}

// The room a glossy surface mirrors: bright sky above, the darker table below.
function surroundings(direction: Vec): Rgb {
    const up = direction.z
    return up > 0
        ? mix(scale(SKY, 0.55), scale(SKY, 1.1), up)
        : mix(scale(GROUND, 0.7), GROUND, up + 1)
}

const mottleNoise = fractal3(noise3(29), 4)

function shade(
    field: Field,
    material: Material,
    p: Vec,
    view: Vec,
    seed: number,
    bounds: Bounds
): Rgb {
    const n = normalAt(field, p)
    const light = SUN
    const lit = softShadow(
        field,
        { x: p.x + n.x * 0.003, y: p.y + n.y * 0.003, z: p.z + n.z * 0.003 },
        light,
        bounds
    )
    const ao = occlusion(field, p, n)
    const facing = dot(n, light)
    const diffuse =
        clamp((facing + material.wrap) / (1 + material.wrap)) *
        Math.min(1, lit + material.wrap * 0.3)
    const mottle = mottleNoise(p.x * 9 + seed, p.y * 9, p.z * 9)
    const albedo = scale(material.albedo, 1 + (mottle - 0.5) * material.mottle)
    const ambient = add(
        scale(SKY, 0.32 * (0.6 + 0.4 * n.z)),
        scale(GROUND, 0.2 * (0.5 - 0.5 * n.z))
    )
    let color = times(albedo, add(scale(SUNLIGHT, diffuse), scale(ambient, ao)))
    const half = normalize({ x: light.x + view.x, y: light.y + view.y, z: light.z + view.z })
    const highlight = Math.max(0, dot(n, half)) ** material.shininess * material.specular * lit
    const tint: Rgb = material.metal ? material.albedo : [1, 1, 1]
    color = add(color, scale(times(SUNLIGHT, tint), highlight))
    const nv = clamp(dot(n, view))
    const fresnel = material.reflect * (0.25 + 0.75 * (1 - nv) ** 4)
    const mirrored = {
        x: 2 * dot(n, view) * n.x - view.x,
        y: 2 * dot(n, view) * n.y - view.y,
        z: 2 * dot(n, view) * n.z - view.z
    }
    color = add(color, scale(times(surroundings(mirrored), tint), fresnel * ao))
    return color
}

function mixed(a: Material, b: Material, by: number): Material {
    const between = (x: number, y: number) => x + (y - x) * by
    return {
        albedo: [
            between(a.albedo[0], b.albedo[0]),
            between(a.albedo[1], b.albedo[1]),
            between(a.albedo[2], b.albedo[2])
        ],
        wrap: between(a.wrap, b.wrap),
        specular: between(a.specular, b.specular),
        shininess: between(a.shininess, b.shininess),
        reflect: between(a.reflect, b.reflect),
        metal: by < 0.5 ? a.metal : b.metal,
        mottle: between(a.mottle, b.mottle)
    }
}

export type PieceRender = {
    field: Field
    materials: readonly Material[]
    camera: Camera
    // Pixels to a square.
    pixels: number
    // The piece's reach round its base centre and its height, in squares.
    radius: number
    top: number
    // Samples a side per pixel.
    supersample?: number
    // A ground the piece stands in, drawn round it: its colour and cover at a point of the
    // table, given how lit it is there.
    ground?: (x: number, y: number, lit: () => number) => [Rgb, number] | undefined
    seed?: number
}

// The piece as seen by the camera, anchored at its base centre.
export function renderPiece(render: PieceRender): Raster {
    const { field, materials, camera, pixels, radius, top } = render
    const ss = render.supersample ?? 3
    const seed = render.seed ?? 0
    const tilt = camera.tilt
    const rise = Math.sqrt(1 - tilt * tilt)
    const view = normalize({ x: 0, y: rise, z: tilt })
    const left = -radius
    const right = radius
    const upper = -(top * rise + radius * tilt)
    const lower = radius * tilt
    const width = Math.ceil((right - left) * pixels)
    const height = Math.ceil((lower - upper) * pixels)
    const anchorX = Math.round(-left * pixels)
    const anchorY = Math.round(-upper * pixels)
    const high = top + 0.2
    const march = (sx: number, sy: number): [Rgb, number] => {
        const { origin, direction } = rayOf(camera, sx, sy, high)
        let t = 0
        const shaded = (p: Vec, hit: Hit): [Rgb, number] => {
            const material = hit.blend
                ? mixed(materials[hit.material], materials[hit.blend.material], hit.blend.by)
                : materials[hit.material]
            return [shade(field, material, p, view, seed, { radius, top }), 1]
        }
        for (let step = 0; step < 160; step++) {
            const p = {
                x: origin.x + direction.x * t,
                y: origin.y + direction.y * t,
                z: origin.z + direction.z * t
            }
            if (p.z < 0) break
            const hit = field(p)
            // A ray that runs out of steps creeping along a surface it grazes, down a narrow slot,
            // has all but met it: it is drawn there rather than left a hole.
            if (hit.distance < 0.0007 || (step === 159 && hit.distance < 0.004))
                return shaded(p, hit)
            t += hit.distance * 0.8
            if (t > 6) break
        }
        if (render.ground === undefined) return [[0, 0, 0], 0]
        // Where the ray meets the table.
        const toGround = direction.z === 0 ? Infinity : -origin.z / direction.z
        const g = {
            x: origin.x + direction.x * toGround,
            y: origin.y + direction.y * toGround,
            z: 0
        }
        const lit = () => softShadow(field, { x: g.x, y: g.y, z: 0.001 }, SUN, { radius, top })
        return render.ground(g.x, g.y, lit) ?? [[0, 0, 0], 0]
    }
    return rasterOf(width, height, anchorX, anchorY, (i, j) => {
        let r = 0
        let g = 0
        let b = 0
        let cover = 0
        for (let v = 0; v < ss; v++) {
            for (let u = 0; u < ss; u++) {
                const sx = left + (i + (u + 0.5) / ss) / pixels
                const sy = upper + (j + (v + 0.5) / ss) / pixels
                const [color, alpha] = march(sx, sy)
                r += color[0] * alpha
                g += color[1] * alpha
                b += color[2] * alpha
                cover += alpha
            }
        }
        if (cover === 0) return [[0, 0, 0], 0]
        return [[r / cover, g / cover, b / cover], cover / (ss * ss)]
    })
}
