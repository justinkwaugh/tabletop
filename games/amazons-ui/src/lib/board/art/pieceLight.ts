// The amazons and the stone arrows, lit pixel by pixel: each pixel's view ray is marched through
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
    smoothstep,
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

export type Hit = { distance: number; material: number }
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

// A turned body: its radius at each height from a smooth curve through the given points, less
// any folds cut into it at each angle and height.
export function lathe(
    points: readonly [number, number][],
    folds?: (angle: number, z: number) => number
) {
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
        const fold = folds ? folds(Math.atan2(p.y, p.x), p.z) : 0
        // Folds steepen the surface, so the distance to it is taken short.
        const side = ((rho - r + fold) / Math.sqrt(1 + slope * slope)) * (folds ? 0.55 : 1)
        return Math.max(side, bottom - p.z, p.z - top)
    }
}

// --- The amazon -------------------------------------------------------------------------------

export const BODY = 0
export const TRIM = 1

// A chess queen dressed for war: a heavy turned base, a skirt narrowing to a belted waist, a
// flared bodice, a collar, and a crown of spear points round a small head.
const QUEEN_PROFILE: readonly [number, number][] = [
    [0.3, 0.0],
    [0.335, 0.025],
    [0.335, 0.065],
    [0.3, 0.095],
    [0.27, 0.115],
    [0.262, 0.14],
    [0.21, 0.24],
    [0.155, 0.36],
    [0.118, 0.47],
    [0.1, 0.54],
    [0.108, 0.6],
    [0.14, 0.68],
    [0.172, 0.75],
    [0.16, 0.79],
    [0.1, 0.81]
]

const queenBody = lathe(QUEEN_PROFILE)
const SPEARS = 7
export const AMAZON_TOP = 1.1
export const AMAZON_RADIUS = 0.345

function crown(p: Vec): number {
    const rho = Math.hypot(p.x, p.y)
    // The cup flares from the collar to its rim.
    const t = clamp((p.z - 0.8) / 0.13)
    const cup = 0.125 + 0.06 * t
    const shell = Math.abs(rho - cup) - 0.017
    // Its rim rises into spear points, each a leaf narrowing to a tip.
    const angle = Math.atan2(p.y, p.x) + Math.PI / 2
    const sector = (angle / (2 * Math.PI)) * SPEARS
    const across = Math.abs(sector - Math.round(sector)) * 2
    const leaf = Math.max(0, 1 - across * 1.9)
    const rim = 0.9 + 0.15 * leaf ** 1.5
    return Math.max(shell, 0.8 - p.z, p.z - rim)
}

function crownTips(p: Vec): number {
    let near = Infinity
    for (let k = 0; k < SPEARS; k++) {
        const a = (2 * Math.PI * k) / SPEARS - Math.PI / 2
        near = Math.min(
            near,
            sphere(p, { x: Math.cos(a) * 0.188, y: Math.sin(a) * 0.188, z: 1.045 }, 0.017)
        )
    }
    return near
}

export const amazonField: Field = (p) => {
    const reach = Math.hypot(p.x, p.y) - AMAZON_RADIUS - 0.02
    if (reach > 0.05) return { distance: reach, material: BODY }
    let body = queenBody(p)
    // A bead round the base's top.
    body = smin(body, torus(p, 0.108, 0.282, 0.018), 0.012)
    const head = sphere(p, { x: 0, y: 0, z: 0.905 }, 0.088)
    body = Math.min(body, head)
    let trim = torus(p, 0.43, 0.143, 0.02)
    trim = Math.min(trim, torus(p, 0.79, 0.165, 0.026))
    trim = Math.min(trim, crown(p))
    trim = Math.min(trim, crownTips(p))
    trim = Math.min(trim, sphere(p, { x: 0, y: 0, z: 1.0 }, 0.027))
    return body <= trim ? { distance: body, material: BODY } : { distance: trim, material: TRIM }
}

// --- The arrow --------------------------------------------------------------------------------

export const STONE = 0
// A stone arrow: a six-sided shaft swelling from its point, two grooves cut round it, and three
// stone fins for fletching at its butt.
export const ARROW_LENGTH = 1.12
const ARROW_POINT = 0.34
const SHAFT = 0.1
const BUTT = 0.118
const FIN_START = 0.8
const FIN_REACH = 0.11
const FIN_THICK = 0.016
// How deep the point buries itself, along the shaft, and how far the shaft leans back towards
// where it came from.
export const BURIED = 0.34
export const LEAN = 0.36
const BOUND = BUTT + FIN_REACH + 0.02

const stoneGrain = fractal3(noise3(71), 2)

// The distance to a regular hexagon of inradius `r` round the origin.
function hexagon(x: number, y: number, r: number): number {
    const k = { x: -0.8660254, y: 0.5, z: 0.57735 }
    let px = Math.abs(x)
    let py = Math.abs(y)
    const d = Math.min(k.x * px + k.y * py, 0)
    px -= 2 * d * k.x
    py -= 2 * d * k.y
    px -= clamp(px, -k.z * r, k.z * r)
    py -= r
    return Math.hypot(px, py) * Math.sign(py)
}

function dart(q: Vec): number {
    // q: along the shaft from its point (z), across it (x, y).
    const a = q.z
    const half =
        a < ARROW_POINT
            ? SHAFT * Math.max(0, a / ARROW_POINT) ** 0.8
            : SHAFT + (BUTT - SHAFT) * ((a - ARROW_POINT) / (ARROW_LENGTH - ARROW_POINT))
    let d = hexagon(q.x, q.y, half) * 0.9
    d = Math.max(d, a - ARROW_LENGTH, -a)
    // Fins: three thin blades, their leading edges swept back towards the butt.
    if (a > FIN_START - 0.02) {
        const rho = Math.hypot(q.x, q.y)
        const angle = Math.atan2(q.y, q.x) + Math.PI / 6
        const sector = (angle / (2 * Math.PI)) * 3
        const across = Math.abs(sector - Math.round(sector)) * ((2 * Math.PI) / 3) * rho
        const sweep = clamp((a - FIN_START) / (ARROW_LENGTH - FIN_START - 0.04))
        const reach = BUTT + FIN_REACH * Math.sqrt(sweep)
        const fin = Math.max(
            across - FIN_THICK,
            rho - reach,
            FIN_START - a,
            a - ARROW_LENGTH + 0.01
        )
        d = Math.min(d, fin)
    }
    for (const groove of [0.64, 0.71]) {
        const into = 1 - Math.abs(a - groove) / 0.011
        if (into > 0) d += 0.007 * into * into
    }
    // Chipped and weathered, near the surface only, where it shows.
    if (d < 0.02) d += (stoneGrain(q.x * 26, q.y * 26, q.z * 26) - 0.5) * 0.008
    return d
}

// The shaft's own frame: its point at `tip`, running along `axis`, square to the screen's sides.
type Frame = { tip: Vec; axis: Vec; side: Vec; up: Vec }

function frameOf(tip: Vec, axis: Vec): Frame {
    const z = normalize(axis)
    const reference = Math.abs(z.z) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 }
    const side = normalize({
        x: reference.y * z.z - reference.z * z.y,
        y: reference.z * z.x - reference.x * z.z,
        z: reference.x * z.y - reference.y * z.x
    })
    const up = {
        x: z.y * side.z - z.z * side.y,
        y: z.z * side.x - z.x * side.z,
        z: z.x * side.y - z.y * side.x
    }
    return { tip, axis: z, side, up }
}

function dartIn(frame: Frame): Field {
    return (p) => {
        const d = { x: p.x - frame.tip.x, y: p.y - frame.tip.y, z: p.z - frame.tip.z }
        const q = { x: dot(d, frame.side), y: dot(d, frame.up), z: dot(d, frame.axis) }
        const along = clamp(q.z, 0, ARROW_LENGTH)
        const bound = Math.hypot(q.x, q.y, q.z - along) - BOUND
        if (bound > 0.05) return { distance: bound, material: STONE }
        return { distance: dart(q), material: STONE }
    }
}

// An arrow buried point first in the square, leaning back along (dx, dy): the way it came from,
// in the screen's plan.
export function buriedArrow(dx: number, dy: number): Field {
    const length = Math.hypot(dx, dy)
    const back =
        length === 0
            ? { x: 0, y: 0, z: 1 }
            : normalize({
                  x: (dx / length) * Math.sin(LEAN),
                  y: (dy / length) * Math.sin(LEAN),
                  z: Math.cos(LEAN)
              })
    const tip = { x: -back.x * BURIED, y: -back.y * BURIED, z: -back.z * BURIED }
    return dartIn(frameOf(tip, back))
}

// An arrow in flight, its point to the right, lying level across the view `height` above the
// table, clear of it so the marcher's table cuts none of it off: the flier the board turns to
// follow its arc.
export function flyingArrow(height: number): Field {
    return dartIn(frameOf({ x: ARROW_LENGTH / 2, y: 0, z: height }, { x: -1, y: 0, z: 0 }))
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
    const d = (x: number, y: number, z: number) => field({ x, y, z }).distance
    return normalize({
        x: d(p.x + e, p.y, p.z) - d(p.x - e, p.y, p.z),
        y: d(p.x, p.y + e, p.z) - d(p.x, p.y - e, p.z),
        z: d(p.x, p.y, p.z + e) - d(p.x, p.y, p.z - e)
    })
}

function softShadow(field: Field, p: Vec, light: Vec): number {
    let shade = 1
    let t = 0.01
    for (let i = 0; i < 28 && t < 1.6; i++) {
        const q = { x: p.x + light.x * t, y: p.y + light.y * t, z: p.z + light.z * t }
        if (q.z < -0.001) break
        const h = field(q).distance
        if (h < 0.0005) return 0
        shade = Math.min(shade, (14 * h) / t)
        t += clamp(h, 0.008, 0.1)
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

function shade(field: Field, material: Material, p: Vec, view: Vec, seed: number): Rgb {
    const n = normalAt(field, p)
    const light = SUN
    const lit = softShadow(
        field,
        { x: p.x + n.x * 0.003, y: p.y + n.y * 0.003, z: p.z + n.z * 0.003 },
        light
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
        for (let step = 0; step < 160; step++) {
            const p = {
                x: origin.x + direction.x * t,
                y: origin.y + direction.y * t,
                z: origin.z + direction.z * t
            }
            if (p.z < 0) break
            const hit = field(p)
            if (hit.distance < 0.0007) {
                return [shade(field, materials[hit.material], p, view, seed), 1]
            }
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
        const lit = () => softShadow(field, { x: g.x, y: g.y, z: 0.001 }, SUN)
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

// The shadow a standing piece casts round its foot, fading out before the edge of its picture.
export function footShadow(radius: number) {
    const dark: Rgb = linear('#1d1712')
    return (x: number, y: number, lit: () => number): [Rgb, number] | undefined => {
        const r = Math.hypot(x, y)
        if (r > radius) return undefined
        const cover = (1 - lit()) * 0.45 * (1 - smoothstep(radius * 0.6, radius, r))
        return cover < 0.004 ? undefined : [dark, cover]
    }
}

// The ground round a buried arrow: its shadow, and the dark of the hole its point went into, as
// darkenings of whatever the board shows there. The struck flagstone under it is drawn on the
// board (boardLight.ts drawRubble).
export function impact() {
    const dark: Rgb = linear('#1d1712')
    return (x: number, y: number, lit: () => number): [Rgb, number] | undefined => {
        const r = Math.hypot(x, y)
        const shadow = r < 0.62 ? (1 - lit()) * 0.5 * (1 - smoothstep(0.45, 0.62, r)) : 0
        const hole = 0.45 * (1 - smoothstep(0.04, 0.12, r))
        const cover = clamp(Math.max(shadow, hole))
        if (cover < 0.004) return undefined
        return [dark, cover]
    }
}
