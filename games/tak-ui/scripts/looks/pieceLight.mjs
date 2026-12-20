// Ray-traced wood pieces for Tak: signed-distance shapes lit pixel by pixel, with a solid wood
// grain texture. Units: a board cell is 100 across. View: orthographic from the near side of the
// table, screen u = x, screen up v = y * tilt + z * cos, where tilt = sin(elevation).

// ---------- noise ----------
function hash3(x, y, z, seed) {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 144665) | 0
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
}
function smooth(t) {
    return t * t * (3 - 2 * t)
}
export function noise3(x, y, z, seed = 0) {
    const xi = Math.floor(x),
        yi = Math.floor(y),
        zi = Math.floor(z)
    const xf = smooth(x - xi),
        yf = smooth(y - yi),
        zf = smooth(z - zi)
    let result = 0
    for (let dz = 0; dz < 2; dz++)
        for (let dy = 0; dy < 2; dy++)
            for (let dx = 0; dx < 2; dx++) {
                const w = (dx ? xf : 1 - xf) * (dy ? yf : 1 - yf) * (dz ? zf : 1 - zf)
                result += w * hash3(xi + dx, yi + dy, zi + dz, seed)
            }
    return result * 2 - 1
}
export function fbm(x, y, z, seed, octaves = 4) {
    let sum = 0,
        amp = 0.5,
        freq = 1
    for (let o = 0; o < octaves; o++) {
        sum += amp * noise3(x * freq, y * freq, z * freq, seed + o * 17)
        freq *= 2.03
        amp *= 0.5
    }
    return sum
}

// ---------- 2D shapes (plan view, piece-local, long axis along x) ----------
function sdBox2(px, py, bx, by) {
    const qx = Math.abs(px) - bx,
        qy = Math.abs(py) - by
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0)
}
// Isosceles trapezoid: half-width r1 at y = -he (near), r2 at y = +he (far). Inigo Quilez.
function sdTrapezoid(px, py, r1, r2, he) {
    const k1x = r2,
        k1y = he
    const k2x = r2 - r1,
        k2y = 2 * he
    px = Math.abs(px)
    const cax = px - Math.min(px, py < 0 ? r1 : r2),
        cay = Math.abs(py) - he
    const dot2 = k2x * k2x + k2y * k2y
    const h = Math.min(Math.max(((k1x - px) * k2x + (k1y - py) * k2y) / dot2, 0), 1)
    const cbx = px - k1x + k2x * h,
        cby = py - k1y + k2y * h
    const s = cbx < 0 && cay < 0 ? -1 : 1
    return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby))
}

// A disk of radius r cut by the line y = h, keeping the part above it. Inigo Quilez.
function sdCutDisk(px, py, r, h) {
    const w = Math.sqrt(r * r - h * h)
    px = Math.abs(px)
    const s = Math.max((h - r) * px * px + w * w * (h + r - 2 * py), h * px - w * py)
    if (s < 0) return Math.hypot(px, py) - r
    if (px < w) return h - py
    return Math.hypot(px - w, py - h)
}

// ---------- piece specs ----------
// The square stones are 58 across. The shaped stones keep their own proportions, scaled so their
// widest is too (src/lib/board/footprint.ts scales its outlines the same).
const SQUARE_WIDTH = 58
export const SHAPED_SCALE = { trapezoid: SQUARE_WIDTH / 66, d: SQUARE_WIDTH / 62 }

// A plan's signed distance with the shape scaled by `scale` about its centre.
function scaled(plan, scale) {
    return (x, y) => plan(x / scale, y / scale) * scale
}

// Each spec gives a 2D sdf (already shrunk by the corner rounding), thickness and edge rounding.
export const SHAPES = {
    // The maple stones: a trapezoid, long side 66, short 44, 50 deep, before scaling.
    trapezoid: {
        thickness: 18.6,
        edge: 2.2,
        corner: 3.5 * SHAPED_SCALE.trapezoid,
        plan: scaled(
            (x, y) => sdTrapezoid(x, y, 33 - 3.5, 22 - 3.5, 25 - 3.5) - 3.5,
            SHAPED_SCALE.trapezoid
        ),
        // standing: rests on the long side
        halfDepth: 25 * SHAPED_SCALE.trapezoid
    },
    // The walnut stones, from the published drawing: a 1.25" circle cut straight across, 1.0" deep,
    // so the flat side (1.0") is narrower than the round part and the piece has a slight waist.
    // A board unit is 1/49.6", the piece 62 across before scaling.
    d: {
        thickness: 18.6,
        edge: 2.4,
        corner: 3 * SHAPED_SCALE.d,
        plan: scaled((x, y) => {
            const c = 3
            const r = 31
            // The circle's centre lies 0.6 of the radius above the flat side; the piece is centred
            // on its own depth.
            const cut = 0.6 * r
            const centre = -(r + cut) / 2 + cut
            return sdCutDisk(x, y - centre, r - c, -(cut - c)) - c
        }, SHAPED_SCALE.d),
        halfDepth: 24.8 * SHAPED_SCALE.d
    },
    square: {
        thickness: 18.6,
        edge: 2.2,
        corner: 4,
        plan: (x, y) => sdBox2(x, y, 29 - 4, 29 - 4) - 4,
        halfDepth: 29
    }
}

// A turned capstone like the box cover's: two rounded rings on the base, a collar tapering into a
// slender neck, a head flaring to a wide shoulder, and a small domed cap. Radius at each height
// (z from 0 to height), through these points, as a smooth curve that keeps each ring's bulge.
export const CAPSTONE = {
    height: 68,
    profile: [
        // [z, r]
        // the lower ring, standing on the board
        [0, 18.2],
        [0.6, 19.2],
        [2, 19.8],
        [4.6, 20],
        [7.2, 19.6],
        [8.6, 18.6],
        [9.3, 17.6],
        // the upper ring
        [10, 18.6],
        [11.4, 19.4],
        [13.4, 19.6],
        [15.4, 19.2],
        [16.6, 18],
        [17.4, 16],
        // the collar, tapering to the neck
        [17.8, 15],
        [21, 14],
        [25.6, 12.6],
        [26.6, 12.2],
        [27.2, 10.6],
        [28.6, 9.6],
        [30, 9.8],
        // the head, a straight cone flaring to its shoulder
        [33, 11.3],
        [37, 13.2],
        [41, 15.1],
        [45, 17],
        [48.6, 18.8],
        [50.6, 19.6],
        [52.6, 19.6],
        [54.2, 18.8],
        [57, 16.4],
        [60, 14.4],
        // a groove, then the domed cap
        [60.8, 13.4],
        [61.6, 13.8],
        [64, 13.6],
        [65.8, 12.6],
        [67, 10.4],
        [67.7, 6],
        [68, 0]
    ]
}

// Slopes for a monotone cubic through the profile (Fritsch–Carlson): flat at each bulge and groove,
// never overshooting between points.
const CAP_SLOPES = (() => {
    const p = CAPSTONE.profile
    const n = p.length
    const secant = p.slice(1).map(([z, r], i) => (r - p[i][1]) / (z - p[i][0]))
    const m = p.map((_, i) =>
        i === 0
            ? secant[0]
            : i === n - 1
              ? secant[n - 2]
              : secant[i - 1] * secant[i] <= 0
                ? 0
                : (secant[i - 1] + secant[i]) / 2
    )
    for (let i = 0; i < n - 1; i++) {
        if (secant[i] === 0) {
            m[i] = m[i + 1] = 0
            continue
        }
        const a = m[i] / secant[i]
        const b = m[i + 1] / secant[i]
        const h = Math.hypot(a, b)
        if (h > 3) {
            m[i] = (3 * a * secant[i]) / h
            m[i + 1] = (3 * b * secant[i]) / h
        }
    }
    return m
})()

function capRadius(z) {
    const p = CAPSTONE.profile
    if (z <= 0) return p[0][1]
    for (let i = 1; i < p.length; i++) {
        if (z <= p[i][0]) {
            const [z0, r0] = p[i - 1]
            const [z1, r1] = p[i]
            const h = z1 - z0
            const t = (z - z0) / h
            const t2 = t * t
            const t3 = t2 * t
            return (
                (2 * t3 - 3 * t2 + 1) * r0 +
                (t3 - 2 * t2 + t) * h * CAP_SLOPES[i - 1] +
                (-2 * t3 + 3 * t2) * r1 +
                (t3 - t2) * h * CAP_SLOPES[i]
            )
        }
    }
    return 0
}

export const CAPSTONE_RADIUS = Math.max(...CAPSTONE.profile.map(([, r]) => r))

// The capstone's outline in a half section (r, z) as a fine polyline: up the axis-side base, the
// profile, down the axis from the top.
const CAP_OUTLINE = (() => {
    const points = [[0, 0]]
    for (let z = 0; z <= CAPSTONE.height; z += 0.05) points.push([capRadius(z), z])
    points.push([0, CAPSTONE.height])
    return points
})()

// Signed distance to the section, precomputed on a fine (r, z) grid: exact, so rays can march
// through steep steps and grooves without tearing.
const CAP_GRID = (() => {
    const step = 0.1
    const pad = 4
    const rCount = Math.ceil((CAPSTONE_RADIUS + pad) / step) + 1
    const zMin = -pad
    const zCount = Math.ceil((CAPSTONE.height + 2 * pad) / step) + 1
    const field = new Float32Array(rCount * zCount)
    const outline = CAP_OUTLINE
    for (let j = 0; j < zCount; j++) {
        const z = zMin + j * step
        const radius = z < 0 || z > CAPSTONE.height ? -1 : capRadius(z)
        for (let i = 0; i < rCount; i++) {
            const r = i * step
            // Straight across to the profile bounds the distance, so only outline points within
            // that height need checking.
            let best = radius < 0 ? Infinity : (r - radius) ** 2
            for (let k = 1; k < outline.length; k++) {
                const near = Math.min(Math.abs(outline[k][1] - z), Math.abs(outline[k - 1][1] - z))
                if (near * near > best) continue
                const [ax, ay] = outline[k - 1]
                const [bx, by] = outline[k]
                const dx = bx - ax
                const dy = by - ay
                const t = Math.max(
                    0,
                    Math.min(1, ((r - ax) * dx + (z - ay) * dy) / (dx * dx + dy * dy))
                )
                const ex = r - ax - dx * t
                const ey = z - ay - dy * t
                const d2 = ex * ex + ey * ey
                if (d2 < best) best = d2
            }
            field[j * rCount + i] = (r < radius ? -1 : 1) * Math.sqrt(best)
        }
    }
    return { step, zMin, rCount, zCount, field }
})()

function capDistance(r, z) {
    const { step, zMin, rCount, zCount, field } = CAP_GRID
    const fi = r / step
    const fj = (z - zMin) / step
    if (fi >= rCount - 1 || fj < 0 || fj >= zCount - 1) {
        // Outside the grid: the distance to a box round the capstone, never more than the truth.
        const dr = r - CAPSTONE_RADIUS
        const dz = Math.max(-z, z - CAPSTONE.height, 0)
        return Math.hypot(Math.max(dr, 0), dz) || Math.max(dr, dz)
    }
    const i = Math.floor(fi)
    const j = Math.floor(fj)
    const u = fi - i
    const v = fj - j
    const at = (a, b) => field[b * rCount + a]
    return (
        (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) +
        (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
    )
}

// The solid's signed distance at a local point (x, y on the plan, z up from its base).
function pieceSdf(spec, x, y, z) {
    if (spec.kind === 'capstone') {
        return capDistance(Math.hypot(x, y), z)
    }
    const shape = SHAPES[spec.shape]
    const e = shape.edge
    let px = x,
        py = y,
        pz = z
    if (spec.kind === 'wall') {
        // Stood on its long (near) side: plan y becomes height.
        const h = shape.halfDepth
        px = x
        py = z - h
        pz = y + shape.thickness / 2
    }
    const d2 = shape.plan(px, py) + e
    const hz = Math.abs(pz - shape.thickness / 2) - shape.thickness / 2 + e
    return Math.min(Math.max(d2, hz), 0) + Math.hypot(Math.max(d2, 0), Math.max(hz, 0)) - e
}

// ---------- wood ----------
export const WOODS = {
    cherry: {
        early: [0.8, 0.56, 0.39],
        late: [0.68, 0.43, 0.29],
        ringSpacing: 7,
        contrast: 0.45,
        streak: 0.07,
        figure: 0.035
    },
    bloodwood: {
        early: [0.6, 0.22, 0.15],
        late: [0.47, 0.15, 0.1],
        ringSpacing: 3,
        contrast: 0.6,
        streak: 0.1,
        figure: 0.06
    },
    maple: {
        early: [0.92, 0.84, 0.69],
        late: [0.86, 0.74, 0.56],
        ringSpacing: 2.6,
        contrast: 0.55,
        streak: 0.06,
        figure: 0.035
    },
    walnut: {
        early: [0.4, 0.28, 0.21],
        late: [0.24, 0.155, 0.11],
        ringSpacing: 3.4,
        contrast: 0.75,
        streak: 0.12,
        figure: 0.05
    }
}

export function srgbToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}
export function linearToSrgb(c) {
    c = Math.min(Math.max(c, 0), 1)
    return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
}

// Solid wood texture: rings round a log axis along local x (z for the turned capstone), at a
// seeded offset, their spacing varying from year to year, with fine pores along the grain.
export function woodColor(wood, seed, x, y, z, turned) {
    const w = WOODS[wood]
    const rnd = (k) => hash3(seed, k, 7, 99)
    let a, b, along
    if (turned) {
        a = x + 40 + rnd(1) * 80
        b = y - (rnd(2) - 0.5) * 40
        along = z
    } else {
        // The log lies to one side and below, so the top shows long lines and the sides
        // wide, soft bands rather than even stripes.
        a = y + (rnd(1) < 0.5 ? -1 : 1) * (70 + rnd(2) * 160)
        b = z + 30 + rnd(3) * 120
        along = x
    }
    const warp = fbm(along * 0.006 + rnd(4) * 50, a * 0.012, b * 0.012, seed, 3) * 5
    const r = Math.hypot(a, b) + warp
    // Years of uneven growth: the ring index runs unevenly with radius.
    const year = r / w.ringSpacing + fbm(r * 0.04, rnd(5) * 9, 0, seed + 2, 2) * 2.2
    const f = year - Math.floor(year)
    const late = Math.pow(Math.max(0, Math.sin(Math.PI * f)), 6) * w.contrast
    const strength = 0.6 + 0.4 * noise3(Math.floor(year), seed, 3, 11)
    const pores = fbm(along * 0.03, a * 0.9, b * 0.9, seed + 3, 2) * w.streak
    const figure = fbm(along * 0.01, a * 0.05, b * 0.05, seed + 5, 3) * w.figure
    const t = Math.min(Math.max(late * strength + pores, 0), 1)
    return w.early.map((e, i) => {
        const c = srgbToLinear(e) * (1 - t) + srgbToLinear(w.late[i]) * t
        return c * (1 + figure)
    })
}

// ---------- rendering ----------
const LIGHT = normalize([-0.5, -0.38, 0.78])

// How dark a stone's side grows toward the face it rests on (the light it gets there, 1 none
// lost), and over what height: a stone on another shows a dark seam between them.
export const SEAM = { contact: 1, height: 3, rim: 0.55, rimWidth: 1.5 }

// Darkens a look along its outline, `rimWidth` board units in, to `rim` of its light at the very
// edge: where a piece stands in front of another of the same wood, its outline still shows.
function darkenRim(rgba, width, height, scale) {
    const reach = SEAM.rimWidth * scale
    const r = Math.ceil(reach)
    const solid = (x, y) =>
        x >= 0 && y >= 0 && x < width && y < height && rgba[(y * width + x) * 4 + 3] >= 128
    const factors = new Float32Array(width * height).fill(1)
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (rgba[(y * width + x) * 4 + 3] === 0) continue
            let nearest = reach
            for (let dy = -r; dy <= r; dy++) {
                for (let dx = -r; dx <= r; dx++) {
                    if (solid(x + dx, y + dy)) continue
                    nearest = Math.min(nearest, Math.hypot(dx, dy))
                }
            }
            const t = Math.min(1, nearest / reach)
            factors[y * width + x] = SEAM.rim + (1 - SEAM.rim) * t * t
        }
    }
    for (let index = 0; index < factors.length; index++) {
        const o = index * 4
        for (let c = 0; c < 3; c++) rgba[o + c] = Math.round(rgba[o + c] * factors[index])
    }
}

function normalize(v) {
    const l = Math.hypot(v[0], v[1], v[2])
    return [v[0] / l, v[1] / l, v[2] / l]
}

export function pieceBounds(spec) {
    if (spec.kind === 'capstone') return { r: CAPSTONE_RADIUS + 2, h: CAPSTONE.height }
    const shape = SHAPES[spec.shape]
    if (spec.kind === 'wall') return { r: 36, h: shape.halfDepth * 2 }
    return { r: 36, h: shape.thickness }
}

// Renders one piece. `rotation` turns it about its base centre (radians, counter-clockwise seen
// from above). Returns { width, height, anchorX, anchorY, rgba } where the anchor is the screen
// position of the base centre.
export function renderPiece(spec, { tilt, scale, rotation = 0, seed = 1, supersample = 3 }) {
    const cosT = Math.sqrt(1 - tilt * tilt)
    const bounds = pieceBounds(spec)
    const pad = 2
    const minU = -bounds.r - pad,
        maxU = bounds.r + pad
    const minV = -bounds.r * tilt - pad,
        maxV = bounds.r * tilt + bounds.h * cosT + pad
    const width = Math.ceil((maxU - minU) * scale)
    const height = Math.ceil((maxV - minV) * scale)
    const rgba = new Uint8ClampedArray(width * height * 4)
    const dir = [0, cosT, -tilt]
    const cr = Math.cos(-rotation),
        sr = Math.sin(-rotation)
    const local = (p) => [p[0] * cr - p[1] * sr, p[0] * sr + p[1] * cr, p[2]]
    const sdf = (p) => {
        const q = local(p)
        return pieceSdf(spec, q[0], q[1], q[2])
    }
    const normalAt = (p) => {
        const e = 0.05
        const n = [
            sdf([p[0] + e, p[1], p[2]]) - sdf([p[0] - e, p[1], p[2]]),
            sdf([p[0], p[1] + e, p[2]]) - sdf([p[0], p[1] - e, p[2]]),
            sdf([p[0], p[1], p[2] + e]) - sdf([p[0], p[1], p[2] - e])
        ]
        return normalize(n)
    }
    const wood = spec.wood
    const turned = spec.kind === 'capstone'
    const far = 200
    for (let py = 0; py < height; py++) {
        for (let px = 0; px < width; px++) {
            let r = 0,
                g = 0,
                b = 0,
                a = 0
            for (let sy = 0; sy < supersample; sy++) {
                for (let sx = 0; sx < supersample; sx++) {
                    const u = minU + (px + (sx + 0.5) / supersample) / scale
                    const v = maxV - (py + (sy + 0.5) / supersample) / scale
                    // point on the view plane through the origin, then back along the ray
                    let p = [u - dir[0] * far, v * tilt - dir[1] * far, v * cosT - dir[2] * far]
                    let t = 0
                    let hit = false
                    for (let i = 0; i < 160 && t < far * 2; i++) {
                        const q = [p[0] + dir[0] * t, p[1] + dir[1] * t, p[2] + dir[2] * t]
                        const d = sdf(q)
                        if (d < 0.01) {
                            p = q
                            hit = true
                            break
                        }
                        t += Math.max(d, 0.02)
                    }
                    if (!hit) continue
                    const n = normalAt(p)
                    const q = local(p)
                    const base = woodColor(wood, seed, q[0], q[1], q[2], turned)
                    const diffuse = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2])
                    const sky = 0.5 + 0.5 * n[2]
                    const h = normalize([LIGHT[0] - dir[0], LIGHT[1] - dir[1], LIGHT[2] - dir[2]])
                    const spec_ =
                        Math.pow(Math.max(0, n[0] * h[0] + n[1] * h[1] + n[2] * h[2]), 40) * 0.05
                    let light = 0.26 * sky + 0.12 + 0.78 * diffuse
                    if (!turned && SEAM.contact < 1) {
                        // Height above the face it rests on.
                        const t = Math.min(1, Math.max(0, q[2] / SEAM.height))
                        light *= SEAM.contact + (1 - SEAM.contact) * t * t * (3 - 2 * t)
                    }
                    r += base[0] * light + spec_
                    g += base[1] * light + spec_
                    b += base[2] * light + spec_
                    a += 1
                }
            }
            const count = supersample * supersample
            if (a === 0) continue
            const o = (py * width + px) * 4
            rgba[o] = Math.round(linearToSrgb(r / a) * 255)
            rgba[o + 1] = Math.round(linearToSrgb(g / a) * 255)
            rgba[o + 2] = Math.round(linearToSrgb(b / a) * 255)
            rgba[o + 3] = Math.round((a / count) * 255)
        }
    }
    if (SEAM.rim < 1) darkenRim(rgba, width, height, scale)
    return { width, height, anchorX: -minU * scale, anchorY: maxV * scale, rgba }
}

// A piece's shadow on the board, cast away from the lamp, as it stands on the board: soft at its
// edges, softer the higher the part that casts it, with a little contact shadow close round its
// foot. Drawn under a piece higher in a stack, shifted along the light by its height.
export const SHADOW = {
    // Solid at its core: the board draws each stack's stones' shadows together and fades them as
    // one (SHADOW_OPACITY in board/geometry.ts), so where they overlap they do not darken.
    strength: 1,
    color: [0x2a, 0x12, 0x05],
    // Sharpness of the penumbra: higher is sharper.
    sharpness: 5,
    // Every shadow's cell on the board's plane, in board units round the piece's base centre: room
    // for the tallest piece's shadow on the side away from the lamp.
    cell: { minX: -44, maxX: 92, minY: -44, maxY: 82 }
}

// `lean`: how far the light leans from straight above, as a fraction of the lamp's own; a
// steeper lamp casts shorter shadows. `sharpness`: of the penumbra, the lamp's own unless given.
export function renderShadow(
    spec,
    { tilt, scale, rotation = 0, supersample = 2, lean = 1, sharpness = SHADOW.sharpness }
) {
    const { cell, strength, color } = SHADOW
    const light = normalize([LIGHT[0] * lean, LIGHT[1] * lean, LIGHT[2]])
    const width = Math.ceil((cell.maxX - cell.minX) * scale)
    const height = Math.ceil((cell.maxY - cell.minY) * tilt * scale)
    const rgba = new Uint8ClampedArray(width * height * 4)
    const cr = Math.cos(-rotation),
        sr = Math.sin(-rotation)
    const sdf = (x, y, z) => pieceSdf(spec, x * cr - y * sr, x * sr + y * cr, z)
    const shadowAt = (x, y) => {
        const foot = sdf(x, y, 0.4)
        if (foot < 0) return 1
        let open = 1
        let t = 0.6
        for (let i = 0; i < 240 && t < 160; i++) {
            const d = sdf(x + light[0] * t, y + light[1] * t, 0.4 + light[2] * t)
            if (d < 0.001) {
                open = 0
                break
            }
            open = Math.min(open, (sharpness * d) / t)
            t += Math.min(Math.max(d, 0.25), 1.5)
        }
        open = Math.min(1, Math.max(0, open))
        const cast = 1 - open * open * (3 - 2 * open)
        const contact = 0.45 * Math.exp(-foot / 2.2)
        return 1 - (1 - cast) * (1 - contact)
    }
    for (let py = 0; py < height; py++) {
        for (let px = 0; px < width; px++) {
            let sum = 0
            for (let sy = 0; sy < supersample; sy++) {
                for (let sx = 0; sx < supersample; sx++) {
                    const x = cell.minX + (px + (sx + 0.5) / supersample) / scale
                    const y = cell.maxY - (py + (sy + 0.5) / supersample) / (scale * tilt)
                    sum += shadowAt(x, y)
                }
            }
            const o = (py * width + px) * 4
            rgba[o] = color[0]
            rgba[o + 1] = color[1]
            rgba[o + 2] = color[2]
            rgba[o + 3] = Math.round((strength * sum * 255) / (supersample * supersample))
        }
    }
    return { width, height, anchorX: -cell.minX * scale, anchorY: cell.maxY * tilt * scale, rgba }
}
