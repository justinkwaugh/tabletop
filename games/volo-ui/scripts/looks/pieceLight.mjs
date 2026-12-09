// Ray-traced plastic pieces for Volo, the pebble and the printed edition's disc.
// Units are board units (SPACING 60). View: orthographic from the near side of the table, screen
// u = x, screen up v = y * tilt + z * rise, where rise = sqrt(1 - tilt²).

// As DISC_RADIUS and DISC_THICKNESS in src/lib/board/geometry.ts.
export const DISC = { radius: 60 * 0.42, thickness: 60 * 0.42 * 0.6 }

// The lamp: high, to the left and toward the viewer, as in the other abstracts. Shadows take it
// as far away; a piece's own shading takes it as a lamp LAMP_DISTANCE off, so a flat top shades
// across and its sheen sits toward the lamp, as a real top does under a room's light.
export const LIGHT = normalize([-0.5, -0.38, 0.78])
const LAMP_DISTANCE = 140

// Moulded plastic, sampled from the nestorgames photo's lit tops (sRGB 0–1).
export const PLASTICS = {
    yellow: { color: [0.96, 0.77, 0.02], glow: 0.06 },
    blue: { color: [0.16, 0.39, 0.74], glow: 0 }
}

export function srgbToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}
export function linearToSrgb(c) {
    c = Math.min(Math.max(c, 0), 1)
    return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
}
function normalize(v) {
    const l = Math.hypot(v[0], v[1], v[2])
    return [v[0] / l, v[1] / l, v[2] / l]
}

// A plan (2D signed distance) stood up `thickness` from the board, its top and bottom edges
// rounded by `edge`.
function extrude(plan, z, thickness, edge) {
    const d2 = plan + edge
    const hz = Math.abs(z - thickness / 2) - thickness / 2 + edge
    return Math.min(Math.max(d2, hz), 0) + Math.hypot(Math.max(d2, 0), Math.max(hz, 0)) - edge
}

function smoothMin(a, b, k) {
    const h = Math.max(k - Math.abs(a - b), 0) / k
    return Math.min(a, b) - h * h * k * 0.25
}

// The pebble: egg shaped in plan, its round end behind, PEBBLE.size times the disc's radius
// across its plan's circles and half that radius thick, its edges rounding off over 0.44 of its
// height. It points along +y, the way it last flew. As PEBBLE in src/lib/board/geometry.ts.
export const PEBBLE = { size: 1.08, thickness: 0.5 }
const PEBBLE_RADIUS = DISC.radius * PEBBLE.size
const PEBBLE_HEIGHT = PEBBLE_RADIUS * PEBBLE.thickness

function pebbleSdf(x, y, z) {
    const R = PEBBLE_RADIUS
    const back = Math.hypot(x, y + R * 0.18) - R * 0.86
    const front = Math.hypot(x, y - R * 0.46) - R * 0.4
    return extrude(smoothMin(back, front, R * 0.9), z, PEBBLE_HEIGHT, PEBBLE_HEIGHT * 0.44)
}

// Each piece's solid, with its reach from the base centre and its height.
export const SHAPES = {
    disc: {
        reach: DISC.radius,
        height: DISC.thickness,
        sdf: (x, y, z, edge) => extrude(Math.hypot(x, y) - DISC.radius, z, DISC.thickness, edge)
    },
    pebble: {
        reach: PEBBLE_RADIUS * 1.08,
        height: PEBBLE_HEIGHT,
        sdf: pebbleSdf
    }
}

// The solid turned to `heading` degrees, clockwise from straight away from the viewer.
function turnedSdf(shapeName, heading, edge) {
    const shape = SHAPES[shapeName]
    const h = (heading * Math.PI) / 180
    const c = Math.cos(h)
    const s = Math.sin(h)
    return (x, y, z) => shape.sdf(x * c - y * s, x * s + y * c, z, edge)
}

// One piece. Options: tilt, scale (px per unit), edge (the disc's rounding), shine (tight
// highlight strength), sheen (broad soft gloss), fill (light from the viewer's side), shape,
// heading (degrees), supersample. Returns { width, height, anchorX, anchorY, rgba }, the anchor
// being the screen position of the base centre.
export function renderPiece(plasticName, opts) {
    const {
        tilt,
        scale,
        edge = 1.6,
        shine = 0.1,
        sheen = 0.035,
        fill = 0.45,
        shape = 'disc',
        heading = 0,
        supersample = 3
    } = opts
    const plastic = PLASTICS[plasticName]
    const base = plastic.color.map(srgbToLinear)
    const rise = Math.sqrt(1 - tilt * tilt)
    const { reach: radius, height: pieceHeight } = SHAPES[shape]
    const pad = 1.5
    const minU = -radius - pad
    const maxU = radius + pad
    const minV = -radius * tilt - pad
    const maxV = radius * tilt + pieceHeight * rise + pad
    const width = Math.ceil((maxU - minU) * scale)
    const height = Math.ceil((maxV - minV) * scale)
    const rgba = new Uint8ClampedArray(width * height * 4)
    // Toward the viewer is -y; the ray runs away from them and down.
    const dir = tilt === 1 ? [0, 0, -1] : [0, rise, -tilt]
    const solid = turnedSdf(shape, heading, edge)
    const sdf = (p) => solid(p[0], p[1], p[2])
    const normalAt = (p) => {
        const e = 0.02
        return normalize([
            sdf([p[0] + e, p[1], p[2]]) - sdf([p[0] - e, p[1], p[2]]),
            sdf([p[0], p[1] + e, p[2]]) - sdf([p[0], p[1] - e, p[2]]),
            sdf([p[0], p[1], p[2] + e]) - sdf([p[0], p[1], p[2] - e])
        ])
    }
    const lamp = LIGHT.map((c) => c * LAMP_DISTANCE)
    const far = 100
    for (let py = 0; py < height; py++) {
        for (let px = 0; px < width; px++) {
            let r = 0
            let g = 0
            let b = 0
            let hits = 0
            for (let sy = 0; sy < supersample; sy++) {
                for (let sx = 0; sx < supersample; sx++) {
                    const u = minU + (px + (sx + 0.5) / supersample) / scale
                    const v = maxV - (py + (sy + 0.5) / supersample) / scale
                    // The point on the view plane through the origin, then back along the ray.
                    const start =
                        tilt === 1
                            ? [u, v, far]
                            : [u - dir[0] * far, v * tilt - dir[1] * far, v * rise - dir[2] * far]
                    let t = 0
                    let p = null
                    for (let i = 0; i < 200 && t < far * 2; i++) {
                        const q = [
                            start[0] + dir[0] * t,
                            start[1] + dir[1] * t,
                            start[2] + dir[2] * t
                        ]
                        const d = sdf(q)
                        if (d < 0.003) {
                            p = q
                            break
                        }
                        // The pebble's blend is no true distance: step short of it.
                        t += Math.max(d * 0.8, 0.01)
                    }
                    if (p === null) continue
                    const n = normalAt(p)
                    const toLamp = normalize([lamp[0] - p[0], lamp[1] - p[1], lamp[2] - p[2]])
                    const half = normalize([
                        toLamp[0] - dir[0],
                        toLamp[1] - dir[1],
                        toLamp[2] - dir[2]
                    ])
                    const ndl = n[0] * toLamp[0] + n[1] * toLamp[1] + n[2] * toLamp[2]
                    const diffuse = Math.max(0, ndl)
                    const sky = 0.5 + 0.5 * n[2]
                    // Toward the board the side catches less of the room's light.
                    const foot = Math.min(1, p[2] / (pieceHeight * 0.9))
                    const occlusion = 0.8 + 0.2 * foot
                    const ndh = Math.max(0, n[0] * half[0] + n[1] * half[1] + n[2] * half[2])
                    const viewDot = Math.max(0, -(n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2]))
                    const fresnel = 0.04 + 0.96 * Math.pow(1 - viewDot, 5)
                    const gloss =
                        (Math.pow(ndh, 90) * shine + Math.pow(ndh, 10) * sheen) *
                        (0.6 + 0.4 * fresnel * 10)
                    // Key lamp, the room's light from above, and light from the viewer's side of the room, which
                    // keeps a piece's near side close to its top, as in the photos.
                    const light =
                        (0.25 * sky + 0.08 + (1 - fill) * 0.9 * diffuse + fill * 0.75 * viewDot) *
                        occlusion
                    // A little light through the plastic: lightens the shaded parts of a pale colour.
                    const glow = plastic.glow * (1 - diffuse)
                    r += base[0] * (light + glow) + gloss
                    g += base[1] * (light + glow) + gloss
                    b += base[2] * (light + glow) + gloss
                    hits++
                }
            }
            if (hits === 0) continue
            const o = (py * width + px) * 4
            rgba[o] = Math.round(linearToSrgb(r / hits) * 255)
            rgba[o + 1] = Math.round(linearToSrgb(g / hits) * 255)
            rgba[o + 2] = Math.round(linearToSrgb(b / hits) * 255)
            rgba[o + 3] = Math.round((hits / supersample ** 2) * 255)
        }
    }
    return { width, height, anchorX: -minU * scale, anchorY: maxV * scale, rgba }
}

// The piece's shadow on the board, cast away from the lamp, soft at its edges, with a little
// contact shadow close round its foot.
export const SHADOW = {
    color: [0x1c, 0x2a, 0x3a],
    sharpness: 6,
    cell: { minX: -32, maxX: 46, minY: -32, maxY: 44 }
}

export function renderShadow({
    tilt,
    scale,
    edge = 1.6,
    shape = 'disc',
    heading = 0,
    strength = 0.42,
    supersample = 2
}) {
    const { cell, sharpness, color } = SHADOW
    const width = Math.ceil((cell.maxX - cell.minX) * scale)
    const height = Math.ceil((cell.maxY - cell.minY) * tilt * scale)
    const rgba = new Uint8ClampedArray(width * height * 4)
    const sdf = turnedSdf(shape, heading, edge)
    const shadowAt = (x, y) => {
        const foot = sdf(x, y, 0.3)
        if (foot < 0) return 1
        let open = 1
        let t = 0.4
        for (let i = 0; i < 200 && t < 60; i++) {
            const d = sdf(x + LIGHT[0] * t, y + LIGHT[1] * t, 0.3 + LIGHT[2] * t)
            if (d < 0.001) {
                open = 0
                break
            }
            open = Math.min(open, (sharpness * d) / t)
            t += Math.min(Math.max(d, 0.15), 1)
        }
        open = Math.min(1, Math.max(0, open))
        const cast = 1 - open * open * (3 - 2 * open)
        const contact = 0.6 * Math.exp(-foot / 1.2)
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
            rgba[o + 3] = Math.round((strength * sum * 255) / supersample ** 2)
        }
    }
    return { width, height, anchorX: -cell.minX * scale, anchorY: cell.maxY * tilt * scale, rgba }
}
