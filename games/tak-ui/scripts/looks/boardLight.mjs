// The Arcanist's Board ray traced as the pieces are (pieceLight.mjs), from photos of the user's own:
// a cherry slab, its grid V-cut into the top and stained dark, a stained diamond at each corner of
// the grid flush with the top and outlined by a cut, its top edge bevelled at 45 degrees with eased
// creases, all one cherry. Board units: a cell is 100. Seen as the pieces are: screen u = x,
// screen up v = y * tilt + z * cos, the top at z = 0. Seen in perspective from `distance` away, both
// are scaled by distance / (distance + y * cos - z * tilt), as geometry.ts's BoardView projects.
import { fbm, linearToSrgb, noise3, srgbToLinear } from './pieceLight.mjs'

export const BOARD = {
    cell: 100,
    margin: 40,
    // Played on the points, the rim is as wide as keeps the board the size it is played in the
    // squares, a square smaller: half a square more than `margin`. A stone on an outer point then
    // stands as far in from the bevel as one on an outer square. geometry.ts POINTS_MARGIN is the
    // same.
    pointsMargin: 90,
    // 1/2" on the 10" 5x5 board, its top edge bevelled at 45 degrees.
    thickness: 26,
    bevel: 11,
    edge: 1,
    // How far the bevel's creases, with the top and with the side, are eased.
    ease: 3.5,
    // Each diamond's stained face, flush with the top: from its centre to a tip. Measured on the
    // user's board, the face is a quarter of a square across and its outline cut takes it to 0.3.
    diamond: 12.5,
    // The V-cut grid: half its width at the top and its depth.
    groove: { half: 2.3, depth: 2.1 },
    // The V-cut round each diamond, just outside its face, and stained with it: its width.
    outline: 1.8,
    // How far round the board the image reaches over the table for its shadow.
    shadowRoom: { left: 26, right: 44, near: 26, far: 40 },
    // Seen in perspective, the eye is this many of the board's half widths away: its far edge shows
    // about 93.5% as wide as its near one, as Game of Y's board does. geometry.ts PERSPECTIVE.
    perspective: 20
}

const LIGHT = normalize([-0.5, -0.38, 0.78])

function normalize(v) {
    const l = Math.hypot(v[0], v[1], v[2])
    return [v[0] / l, v[1] / l, v[2] / l]
}

const CHERRY = { early: [0.8, 0.55, 0.37], late: [0.62, 0.37, 0.23] }

const lin = (c) => c.map(srgbToLinear)
// The board's shadow on the table, the stacks' on the board (Board.svelte's tak-shadow).
const SHADOW_LIN = lin([0x2a / 255, 0x12 / 255, 0x05 / 255])
// The red stain in the diamonds' pockets, over the cherry's own grain.
const STAIN = [0.5, 0.38, 0.45]
const CHERRY_LIN = { early: lin(CHERRY.early), late: lin(CHERRY.late) }

// Flat-sawn cherry: rings round a log lying under the board, its axis tilted a little, so the top
// cuts them in long cathedral arches; pores and a soft figure along the grain. `along` runs with the
// grain, `across` across it.
export function cherry(along, across, depth, seed) {
    const warp = fbm(along * 0.004, across * 0.02, seed, seed, 3) * 7
    const a = across + 40 * Math.sin(along * 0.0021 + seed)
    const b = 120 + depth + along * 0.07 + warp
    const r = Math.hypot(a, b)
    const year = r / 4.2 + fbm(r * 0.03, seed, 1, seed + 2, 2) * 2
    const f = year - Math.floor(year)
    const late = Math.pow(Math.max(0, Math.sin(Math.PI * f)), 5) * 0.55
    const strength = 0.55 + 0.45 * noise3(Math.floor(year), seed, 3, 11)
    const pores = fbm(along * 0.02, across * 0.9, depth * 0.9, seed + 3, 2) * 0.07
    const figure = fbm(along * 0.004, across * 0.03, 0, seed + 5, 3) * 0.12
    const t = Math.min(Math.max(late * strength + pores, 0), 1)
    return CHERRY_LIN.early.map((e, i) => (e * (1 - t) + CHERRY_LIN.late[i] * t) * (1 + figure))
}

// The board's top: how deep the cuts go at (x, y), what wood shows there, and how much darker the
// floor of a cut is (it is stained and the walls shade it).
function surface(size, x, y) {
    const { cell, diamond, groove, outline } = BOARD
    const g = (size * cell) / 2
    const nx = Math.round((x + g) / cell) * cell - g
    const ny = Math.round((y + g) / cell) * cell - g
    const dx = Math.abs(x - nx)
    const dy = Math.abs(y - ny)
    const onGrid = (value) => Math.abs(value) <= g + 0.001
    const nearVertex = onGrid(nx) && onGrid(ny)
    // A diamond: its stained face, flush with the top, and the stained V-cut round it.
    if (nearVertex) {
        const inset = (diamond - (dx + dy)) / Math.SQRT2
        if (inset > -outline) {
            if (inset >= 0) return { h: 0, inlay: true, stain: 0 }
            // The outline: a V as deep as the grid's, its point midway across.
            const across = Math.abs(inset + outline / 2) / (outline / 2)
            return {
                h: -vCut(across),
                inlay: false,
                stain: across < 0.7 ? 1 : 1 - (across - 0.7) / 0.3
            }
        }
    }
    let d = Infinity
    if (onGrid(nx) && Math.abs(y) <= g) d = Math.min(d, dx)
    if (onGrid(ny) && Math.abs(x) <= g) d = Math.min(d, dy)
    if (d < groove.half) {
        return { h: -vCut(d / groove.half), inlay: false, stain: 1 - d / groove.half }
    }
    return { h: 0, inlay: false, stain: 0 }
}

// The larger of two distances, its crease rounded over about k.
function smoothMax(a, b, k) {
    const h = Math.max(k - Math.abs(a - b), 0) / k
    return Math.max(a, b) + h * h * k * 0.25
}

// How deep the V-cut is a fraction `t` of its half-width from its middle, its point softened.
function vCut(t) {
    const { depth } = BOARD.groove
    return depth * (1 - t) * (1 - 0.12 * Math.exp(-((t / 0.2) ** 2)))
}

function sdRoundBox(x, y, z, bx, by, bz, r) {
    const qx = Math.abs(x) - bx + r
    const qy = Math.abs(y) - by + r
    const qz = Math.abs(z) - bz + r
    return (
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) +
        Math.min(Math.max(qx, qy, qz), 0) -
        r
    )
}

// How far (x, y) on the table lies outside the square footprint of half-width `half`.
function outside(x, y, half) {
    const dx = Math.max(Math.abs(x) - half, 0)
    const dy = Math.max(Math.abs(y) - half, 0)
    return Math.hypot(dx, dy)
}

// How dark the table is at (x, y) round a board of half-width `half` standing `thickness` tall:
// the lamp's shadow, cast away from it and softening with the height of the edge that casts it,
// over a contact shadow close round the base. `shadow`: the cast's length as a fraction of the
// lamp's own, and how many times sharper its blur (as the pieces' straight down).
function tableShadow(
    x,
    y,
    half,
    thickness,
    rot = (x, y) => [x, y],
    shadow = { lean: 1, sharpen: 1 }
) {
    const sx = (-LIGHT[0] / LIGHT[2]) * thickness * shadow.lean
    const sy = (-LIGHT[1] / LIGHT[2]) * thickness * shadow.lean
    let cast = 0
    for (let i = 0; i <= 24; i++) {
        const t = i / 24
        const d = outside(...rot(x - t * sx, y - t * sy), half)
        const soft = 1.5 + (14 * t) / shadow.sharpen
        cast = Math.max(cast, 1 - smoothstep(-soft / 2, soft / 2, d))
    }
    const base = outside(...rot(x, y), half)
    const contact = 1 - (1 - 0.55 * Math.exp(-base / 3.5)) * (1 - 0.2 * Math.exp(-base / 9))
    return 1 - (1 - 0.34 * cast) * (1 - contact)
}

function smoothstep(a, b, x) {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
}

// Renders a board of `size` cells. `vertical` turns the grain to run up and down the screen (the
// board turned a quarter). Returns the image and where the board's centre lies in it.
export function renderBoard(
    size,
    {
        tilt,
        scale,
        vertical = false,
        seed = 3,
        supersample = 2,
        rows,
        angle = 0,
        margin = BOARD.margin,
        distance = Infinity,
        shadow
    }
) {
    const { cell, thickness, edge, bevel, ease } = BOARD
    const half = (size * cell) / 2 + margin
    // The board turned `angle` on the table (radians, counter-clockwise from above): a point on
    // the table into the board's own frame.
    const ca = Math.cos(angle)
    const sa = Math.sin(angle)
    const rot = (x, y) => [x * ca + y * sa, -x * sa + y * ca]
    const reach = half * (Math.abs(ca) + Math.abs(sa))
    const cosT = Math.sqrt(1 - tilt * tilt)
    const room = BOARD.shadowRoom
    const perspective = Number.isFinite(distance)
    // A point on or over the table on screen: u across, v up.
    const shown = (x, y, z) => {
        const s = perspective ? distance / (distance + y * cosT - z * tilt) : 1
        return [x * s, (y * tilt + z * cosT) * s]
    }
    // The image reaches round the board's top and the table's shadow round its foot.
    const corners = [
        ...[-reach, reach].flatMap((x) => [-reach, reach].map((y) => shown(x, y, 0))),
        ...[-reach - room.left, reach + room.right].flatMap((x) =>
            [-(reach + room.near), reach + room.far].map((y) => shown(x, y, -thickness))
        )
    ]
    const minU = Math.min(...corners.map(([u]) => u))
    const maxU = Math.max(...corners.map(([u]) => u))
    const minV = Math.min(...corners.map(([, v]) => v))
    const maxV = Math.max(...corners.map(([, v]) => v)) + 2
    const width = Math.ceil((maxU - minU) * scale)
    const height = Math.ceil((maxV - minV) * scale)
    const [rowStart, rowEnd] = rows ?? [0, height]
    const rgba = new Uint8ClampedArray(width * (rowEnd - rowStart) * 4)
    const surf = (n, x, y) => surface(n, ...rot(x, y))
    const view = [0, cosT, -tilt]
    // The eye, `distance` back along the view from the board's centre.
    const eye = [0, -distance * view[1], -distance * view[2]]
    const halfT = thickness / 2
    // The slab, its top edges bevelled, each crease eased.
    const box = (wx, wy, z) => {
        const [x, y] = rot(wx, wy)
        const slab = sdRoundBox(x, y, z + halfT, half, half, halfT, edge)
        const bevelX = (Math.abs(x) + z - (half - bevel)) / Math.SQRT2
        const bevelY = (Math.abs(y) + z - (half - bevel)) / Math.SQRT2
        return smoothMax(smoothMax(slab, bevelX, ease), bevelY, ease)
    }
    const boxNormal = (p) => {
        const e = 0.02
        return normalize([
            box(p[0] + e, p[1], p[2]) - box(p[0] - e, p[1], p[2]),
            box(p[0], p[1] + e, p[2]) - box(p[0], p[1] - e, p[2]),
            box(p[0], p[1], p[2] + e) - box(p[0], p[1], p[2] - e)
        ])
    }
    const grain = (wx, wy, z, wood) => {
        const [x, y] = rot(wx, wy)
        const along = vertical ? y : x
        const across = vertical ? x : y
        const base = cherry(along, across, z, seed)
        return wood === 'stain' ? base.map((c, i) => c * STAIN[i]) : base
    }
    const shade = (n, base, occlusion, dir) => {
        const diffuse = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2])
        const sky = 0.5 + 0.5 * n[2]
        const h = normalize([LIGHT[0] - dir[0], LIGHT[1] - dir[1], LIGHT[2] - dir[2]])
        const sheen = Math.pow(Math.max(0, n[0] * h[0] + n[1] * h[1] + n[2] * h[2]), 24) * 0.035
        const light = (0.26 * sky + 0.12) * occlusion + 0.78 * diffuse
        return base.map((c) => c * light + sheen)
    }
    // A lamp above the table's near left: the board a little brighter there, falling off across it.
    const pool = (x, y) =>
        1.06 -
        0.12 *
            Math.min(
                1,
                Math.hypot((x + half * 0.5) / (half * 2.2), (y + half * 0.4) / (half * 2.2)) ** 2 *
                    2.2
            )
    for (let py = rowStart; py < rowEnd; py++) {
        for (let px = 0; px < width; px++) {
            // Premultiplied: the board's samples opaque, the table's as its shadow.
            let sum = [0, 0, 0]
            let cover = 0
            for (let sy = 0; sy < supersample; sy++) {
                for (let sx = 0; sx < supersample; sx++) {
                    const u = minU + (px + (sx + 0.5) / supersample) / scale
                    const v = maxV - (py + (sy + 0.5) / supersample) / scale
                    // The ray through the pixel's spot on the plane through the board's centre,
                    // square to the view: parallel to the view, or from the eye.
                    const spot = [u, v * tilt, v * cosT]
                    const dir = perspective
                        ? normalize([spot[0] - eye[0], spot[1] - eye[1], spot[2] - eye[2]])
                        : view
                    // Start well in front of the slab, above its top, whatever row the pixel looks at.
                    const far = 2 * (half + thickness) + 100
                    let p = [spot[0] - dir[0] * far, spot[1] - dir[1] * far, spot[2] - dir[2] * far]
                    // Find the slab.
                    let t = 0
                    let hit = false
                    for (let i = 0; i < 400 && t < 5000; i++) {
                        const q = [p[0] + dir[0] * t, p[1] + dir[1] * t, p[2] + dir[2] * t]
                        const d = box(q[0], q[1], q[2])
                        if (d < 0.005) {
                            p = q
                            hit = true
                            break
                        }
                        t += Math.max(d, 0.01)
                    }
                    if (!hit) {
                        // The table, the board's foot down at z = -thickness.
                        const along = (-thickness - spot[2]) / dir[2]
                        // Faded out before the image's edge, so the edge never shows.
                        const inside = Math.min(u - minU, maxU - u, v - minV, maxV - v)
                        const a =
                            tableShadow(
                                spot[0] + dir[0] * along,
                                spot[1] + dir[1] * along,
                                half,
                                thickness,
                                rot,
                                shadow
                            ) * smoothstep(0, 12, inside)
                        sum = sum.map((c, i) => c + SHADOW_LIN[i] * a)
                        cover += a
                        continue
                    }
                    let color
                    const n = boxNormal(p)
                    if (n[2] > 0.999 && p[2] > -0.01) {
                        // The flat top: follow the ray down into any cut.
                        let q = p
                        let s = surf(size, q[0], q[1])
                        if (s.h < 0) {
                            const step = 0.04
                            for (let i = 0; i < 80; i++) {
                                const next = [
                                    q[0] + dir[0] * step,
                                    q[1] + dir[1] * step,
                                    q[2] + dir[2] * step
                                ]
                                const ns = surf(size, next[0], next[1])
                                q = next
                                s = ns
                                if (q[2] <= ns.h) break
                            }
                        }
                        const e = 0.06
                        const hx = surf(size, q[0] + e, q[1]).h - surf(size, q[0] - e, q[1]).h
                        const hy = surf(size, q[0], q[1] + e).h - surf(size, q[0], q[1] - e).h
                        const cn = normalize([-hx / (2 * e), -hy / (2 * e), 1])
                        const base = grain(q[0], q[1], q[2], s.inlay ? 'stain' : 'cherry')
                        const stained = base.map((c) => c * (1 - 0.5 * s.stain))
                        color = shade(cn, stained, 1 - 0.55 * s.stain, dir).map(
                            (c) => c * pool(q[0], q[1])
                        )
                    } else if (n[2] > 0.9) {
                        // The eased crease from the top into the bevel: still the cherry veneer.
                        color = shade(n, grain(p[0], p[1], p[2], 'cherry'), 1, dir).map(
                            (c) => c * pool(p[0], p[1])
                        )
                    } else {
                        // The bevel and the side, the same cherry as the top: the bevel a shade
                        // paler where its cut catches the light, the side a shade deeper,
                        // blended round the eased crease between them.
                        const facing = Math.min(1, Math.max(0, (n[2] - 0.25) / 0.35))
                        const tone = 0.86 + 0.22 * facing
                        const base = grain(p[0], p[1], p[2], 'cherry').map((c) => c * tone)
                        color = shade(n, base, 1, dir).map((c) => c * pool(p[0], p[1]))
                    }
                    sum = sum.map((c, i) => c + color[i])
                    cover++
                }
            }
            if (cover < 1e-4) continue
            const count = supersample * supersample
            const o = ((py - rowStart) * width + px) * 4
            rgba[o] = Math.round(linearToSrgb(sum[0] / cover) * 255)
            rgba[o + 1] = Math.round(linearToSrgb(sum[1] / cover) * 255)
            rgba[o + 2] = Math.round(linearToSrgb(sum[2] / cover) * 255)
            rgba[o + 3] = Math.round((cover / count) * 255)
        }
    }
    return {
        width,
        height,
        rgba,
        x: minU,
        y: -maxV,
        unitsWide: maxU - minU,
        unitsHigh: maxV - minV
    }
}
