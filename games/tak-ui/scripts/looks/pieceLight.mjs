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
// Each spec gives a 2D sdf (already shrunk by the corner rounding), thickness and edge rounding.
export const SHAPES = {
    // The maple stones: a trapezoid, long side 66, short 44, 50 deep.
    trapezoid: {
        thickness: 18.6,
        edge: 2.2,
        corner: 3.5,
        plan: (x, y) => sdTrapezoid(x, y, 33 - 3.5, 22 - 3.5, 25 - 3.5) - 3.5,
        // standing: rests on the long side
        halfDepth: 25
    },
    // The walnut stones, from the published drawing: a 1.25" circle cut straight across, 1.0" deep,
    // so the flat side (1.0") is narrower than the round part and the piece has a slight waist.
    // A board unit is 1/49.6", the piece 62 across.
    d: {
        thickness: 18.6,
        edge: 2.4,
        corner: 3,
        plan: (x, y) => {
            const c = 3
            const r = 31
            // The circle's centre lies 0.6 of the radius above the flat side; the piece is centred
            // on its own depth.
            const cut = 0.6 * r
            const centre = -(r + cut) / 2 + cut
            return sdCutDisk(x, y - centre, r - c, -(cut - c)) - c
        },
        halfDepth: 24.8
    },
    square: {
        thickness: 18.6,
        edge: 2.2,
        corner: 4,
        plan: (x, y) => sdBox2(x, y, 29 - 4, 29 - 4) - 4,
        halfDepth: 29
    }
}

// A turned capstone: radius at each height (z from 0 to height), as a smooth profile.
export const CAPSTONE = {
    height: 60,
    profile: [
        // [z, r]
        [0, 19.5],
        [1.5, 20.5],
        [4.5, 20.5],
        [6.5, 18.5],
        [9.5, 14.2],
        [13, 14.6],
        [19, 14.4],
        [27, 11.6],
        [33, 9.2],
        [35, 10.6],
        [36.5, 12.2],
        [39.5, 12.2],
        [41, 10.4],
        [43, 8.2],
        [45, 8.6],
        [47.5, 9.8],
        [51, 10.2],
        [54.5, 9.4],
        [57.5, 6.8],
        [59.4, 3],
        [60, 0]
    ]
}

function capRadius(z) {
    const p = CAPSTONE.profile
    if (z <= 0) return p[0][1]
    for (let i = 1; i < p.length; i++) {
        if (z <= p[i][0]) {
            const [z0, r0] = p[i - 1]
            const [z1, r1] = p[i]
            const t = (z - z0) / (z1 - z0)
            // smooth between profile points
            const s = t * t * (3 - 2 * t)
            return r0 + (r1 - r0) * (0.5 * t + 0.5 * s)
        }
    }
    return 0
}

// The solid's signed distance at a local point (x, y on the plan, z up from its base).
function pieceSdf(spec, x, y, z) {
    if (spec.kind === 'capstone') {
        const r = Math.hypot(x, y)
        const d = r - capRadius(z)
        return Math.max(d * 0.7, -z, z - CAPSTONE.height)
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

function normalize(v) {
    const l = Math.hypot(v[0], v[1], v[2])
    return [v[0] / l, v[1] / l, v[2] / l]
}

export function pieceBounds(spec) {
    if (spec.kind === 'capstone') return { r: 23, h: CAPSTONE.height }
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
                    const light = 0.26 * sky + 0.12 + 0.78 * diffuse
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

export function renderShadow(spec, { tilt, scale, rotation = 0, supersample = 2 }) {
    const { cell, sharpness, strength, color } = SHADOW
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
            const d = sdf(x + LIGHT[0] * t, y + LIGHT[1] * t, 0.4 + LIGHT[2] * t)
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
