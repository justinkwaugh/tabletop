// The boards' tops painted from their whole height map at once, so they shade with the shadows
// the ground casts and the darkening in its hollows as well as with the sun's angle; drawn
// straight down for the flat view, or as the tilted view sees it, the higher ground standing up
// the picture over what lies beyond it.
import type { Geometry } from '@tabletop/kings-valley'
import {
    clamp,
    mix,
    normalize,
    scale,
    smoothstep,
    type Raster,
    type Rgb,
    type Vec
} from './noise.js'
import { SUN } from './light.js'
import { Floor } from './boardLight.js'
import { RAISED, TILT, turnPoint } from '../view.js'
import type { Painter } from './surface.js'

const WHITE: Rgb = [1, 1, 1]
const SKY: Rgb = [0.6, 0.68, 0.78]
const VIEW = normalize({ x: 0, y: Math.sqrt(1 - TILT * TILT), z: TILT })
const HALF = normalize({ x: SUN.x + VIEW.x, y: SUN.y + VIEW.y, z: SUN.z + VIEW.z })
// The sun across the plan (x right, y away) and how steeply it falls.
const SUN_PLAN = { x: SUN.x, y: -SUN.y }
const SUN_FLAT = Math.hypot(SUN_PLAN.x, SUN_PLAN.y)
const SUN_RISE = SUN.z / SUN_FLAT

const sunOn = (n: Vec) => Math.max(0, n.x * HALF.x + n.y * HALF.y + n.z * HALF.z)

function lambert(n: Vec): number {
    return Math.max(0, n.x * SUN.x + n.y * SUN.y + n.z * SUN.z)
}

// A part of the board, in cell widths from its top left, to paint alone for a closer look.
export type Window = { left: number; top: number; width: number; height: number }

export type Painting = {
    // How far the plan is turned round on screen, in degrees anticlockwise.
    turn?: number
    // Drawn as the tilted view sees it: higher ground stands up the picture and hides what lies
    // beyond it, lower ground sinks; the picture is the board's top squashed by TILT, reaching
    // RAISED above it.
    seen?: boolean
    // A white balance over everything: the light's warmth.
    grade?: Rgb
    window?: Window
}

// Painted a pixel at a time, fine work, a haft or a blade's edge, and the shadows and hollows
// round it, shows in steps: so the board is painted `SUPERSAMPLE` times as finely and shrunk.
const SUPERSAMPLE = 2

// The board's top, `pixels` to a cell.
export function paintSeenBoard(
    geometry: Geometry,
    pixels: number,
    plain: Painter,
    painting: Painting = {}
): Raster {
    return shrink(paintAt(geometry, pixels * SUPERSAMPLE, plain, painting), SUPERSAMPLE)
}

// A picture `k` times smaller, each pixel the average of those it covered, weighed by how much
// of each is there.
function shrink(big: Raster, k: number): Raster {
    const width = Math.floor(big.width / k)
    const height = Math.floor(big.height / k)
    const rgba = new Uint8ClampedArray(width * height * 4)
    for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
            let r = 0
            let g = 0
            let b = 0
            let a = 0
            for (let y = 0; y < k; y++) {
                for (let x = 0; x < k; x++) {
                    const o = ((j * k + y) * big.width + i * k + x) * 4
                    const alpha = big.rgba[o + 3]
                    r += big.rgba[o] * alpha
                    g += big.rgba[o + 1] * alpha
                    b += big.rgba[o + 2] * alpha
                    a += alpha
                }
            }
            const o = (j * width + i) * 4
            if (a > 0) {
                rgba[o] = r / a
                rgba[o + 1] = g / a
                rgba[o + 2] = b / a
            }
            rgba[o + 3] = a / (k * k)
        }
    }
    return { width, height, rgba, anchorX: big.anchorX / k, anchorY: big.anchorY / k }
}

function paintAt(
    geometry: Geometry,
    pixels: number,
    plain: Painter,
    { turn = 0, seen = false, grade = [1, 1, 1], window }: Painting
): Raster {
    const floor = new Floor(geometry)
    const bounds = floor.bounds(turn)
    // Drawn on screen, the plan turned round under it.
    const plan = (x: number, y: number) => turnPoint({ x, y }, -turn)
    const painter: Painter = {
        ground: (x, y) => {
            const p = plan(x, y)
            return plain.ground(p.x, p.y)
        },
        ripple: (x, y) => {
            const p = plan(x, y)
            return plain.ripple?.(p.x, p.y) ?? 0
        }
    }
    const edgeAt = (x: number, y: number) => {
        const p = plan(x, y)
        return floor.edge(p.x, p.y)
    }
    const left = bounds.left + (window?.left ?? 0)
    const top = bounds.top - (window?.top ?? 0)
    const width = Math.round((window?.width ?? bounds.right - bounds.left) * pixels)
    const height = Math.round((window?.height ?? bounds.top - bounds.bottom) * pixels)
    // A margin for the shadows and darkening reaching in from outside the window.
    const margin = Math.ceil(0.08 * pixels)
    const W = width + 2 * margin
    const H = height + 2 * margin
    const at = (i: number, j: number) => ({
        x: left + (i - margin + 0.5) / pixels,
        y: top - (j - margin + 0.5) / pixels
    })
    const heights = new Float32Array(W * H)
    const grounds = new Array(W * H)
    for (let j = 0; j < H; j++) {
        for (let i = 0; i < W; i++) {
            const p = at(i, j)
            const g =
                edgeAt(p.x, p.y) > 0.02 ? { height: 0, color: [0, 0, 0] } : painter.ground(p.x, p.y)
            grounds[j * W + i] = g
            heights[j * W + i] = g.height
        }
    }
    const h = (i: number, j: number) =>
        heights[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))]
    // Darkening where the ground round a point stands above it: crevices, gaps, the foot of a
    // bank.
    const rings = [0.006, 0.016, 0.035].map((r) => Math.max(1, Math.round(r * pixels)))
    const angles = Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4)
    // The sun's way in pixels: i to the right, j down the image.
    const stepI = SUN_PLAN.x / SUN_FLAT
    const stepJ = -SUN_PLAN.y / SUN_FLAT
    const reach = Math.round(0.16 * pixels)

    const rgba = new Uint8ClampedArray(width * height * 4)
    // The face seen at each pixel: the water's where it covers the ground.
    const surface = new Float32Array(width * height)
    for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
            const I = i + margin
            const J = j + margin
            const p = at(I, J)
            const cover = clamp(-edgeAt(p.x, p.y) * pixels + 0.5)
            const o = (j * width + i) * 4
            const ground = grounds[J * W + I]
            const here = heights[J * W + I]
            surface[j * width + i] = Math.max(here, ground.water?.level ?? here)
            if (cover === 0) continue
            const dx = (h(I + 1, J) - h(I - 1, J)) * pixels * 0.5
            const dy = (h(I, J - 1) - h(I, J + 1)) * pixels * 0.5
            const n = normalize({ x: -dx, y: dy, z: 1 })
            let occlusion = 0
            for (const r of rings) {
                let ring = 0
                for (const a of angles) {
                    const rise =
                        h(I + Math.round(Math.cos(a) * r), J + Math.round(Math.sin(a) * r)) - here
                    ring += clamp((rise * pixels) / r)
                }
                occlusion += ring / angles.length
            }
            occlusion = clamp(occlusion / rings.length)
            // Soft shadow: how far the ground towards the sun stands above the sun's ray.
            let shade = 0
            for (let k = 1; k <= reach; k++) {
                const above =
                    h(Math.round(I + stepI * k), Math.round(J + stepJ * k)) -
                    here -
                    (k / pixels) * SUN_RISE
                if (above > 0)
                    shade = Math.max(shade, clamp((above * pixels) / 1.5) * (1 - k / (reach + 1)))
            }
            const sun = lambert(n) * (1 - shade)
            const flat = lambert({ x: 0, y: 0, z: 1 })
            const light = (0.38 + 0.62 * (sun / flat)) * (1 - occlusion * 0.55)
            let color = scale(ground.color, light)
            if (ground.gloss) {
                const tipped = clamp(n.y * 6 + 0.35)
                color = mix(
                    color,
                    SKY,
                    ground.gloss * (0.015 + 0.2 * tipped * tipped) * (1 - occlusion)
                )
                color = mix(color, WHITE, clamp(sunOn(n) ** 90 * ground.gloss * 1.6 * (1 - shade)))
            }
            const water = ground.water
            if (water !== undefined && here < water.level) {
                const depth = water.level - here
                const murk = 1 - Math.exp(-depth * water.density)
                color = mix(scale(color, 0.85), water.tint, murk)
                const e = 0.004
                const ripple = painter.ripple ?? (() => 0)
                const rx = (ripple(p.x + e, p.y) - ripple(p.x - e, p.y)) / (2 * e)
                const ry = (ripple(p.x, p.y + e) - ripple(p.x, p.y - e)) / (2 * e)
                const face = normalize({ x: -rx, y: ry, z: 1 })
                const tipped = clamp(face.y * 8 + 0.5)
                color = mix(color, SKY, (0.04 + 0.16 * tipped * tipped) * (0.35 + 0.65 * murk))
                color = mix(color, WHITE, clamp(sunOn(face) ** 600 * 0.8))
                color = mix(color, scale(color, 0.75), smoothstep(0.003, 0, depth) * 0.5)
            }
            for (let c = 0; c < 3; c++) rgba[o + c] = Math.round(srgb(color[c] * grade[c]) * 255)
            rgba[o + 3] = Math.round(cover * 255)
        }
    }
    if (!seen) return { width, height, rgba, anchorX: 0, anchorY: 0 }
    return tilted(width, height, rgba, surface, pixels)
}

// The plan's picture as seen from the near side at TILT: walked from the near edge to the far,
// each point drawn up the picture by its height, over whatever nearer and lower lies there.
function tilted(
    width: number,
    height: number,
    plan: Uint8ClampedArray,
    surface: Float32Array,
    pixels: number
): Raster {
    const rise = Math.sqrt(1 - TILT * TILT)
    // Room above the board's top for ground standing up to RAISED above it.
    const headroom = Math.round(RAISED * pixels * rise)
    const out = Math.round(height * TILT) + headroom
    const rgba = new Uint8ClampedArray(width * out * 4)
    const STEPS = 4
    const color = [0, 0, 0, 0]
    const partial = [0, 0, 0, 0]
    const put = (r: number, i: number, c: number[]) => {
        const o = (r * width + i) * 4
        for (let n = 0; n < 4; n++) rgba[o + n] = Math.round(c[n])
    }
    for (let i = 0; i < width; i++) {
        // Rows from `horizon` down are covered; the row above it may be covered only in part, its
        // lower `cover` by what has been drawn there, to be finished by what lies beyond.
        let horizon = out
        let partialRow = -1
        let cover = 0
        for (let k = height * STEPS - 1; k >= 0; k--) {
            const f = (k + 0.5) / STEPS - 0.5
            const j0 = Math.max(0, Math.floor(f))
            const j1 = Math.min(height - 1, j0 + 1)
            const t = clamp(f - j0)
            const lift =
                (surface[j0 * width + i] * (1 - t) + surface[j1 * width + i] * t) * pixels * rise
            // Where this strip's top edge falls, rows running from r to r + 1.
            const y = (f + 0.5) * TILT - lift + headroom
            if (y >= horizon) continue
            const a = (j0 * width + i) * 4
            const b = (j1 * width + i) * 4
            for (let n = 0; n < 4; n++) color[n] = plan[a + n] * (1 - t) + plan[b + n] * t
            const edge = Math.max(-1, Math.floor(y))
            for (let r = Math.max(0, edge + 1); r < horizon; r++) {
                if (r === partialRow) {
                    for (let n = 0; n < 4; n++)
                        partial[n] = partial[n] * cover + color[n] * (1 - cover)
                    put(r, i, partial)
                    partialRow = -1
                } else put(r, i, color)
            }
            if (edge >= 0) {
                const covers = edge + 1 - y
                if (partialRow === edge) {
                    if (covers > cover) {
                        for (let n = 0; n < 4; n++)
                            partial[n] = (partial[n] * cover + color[n] * (covers - cover)) / covers
                        cover = covers
                    }
                } else {
                    partialRow = edge
                    cover = covers
                    for (let n = 0; n < 4; n++) partial[n] = color[n]
                }
            }
            horizon = Math.max(0, edge + 1)
        }
        // Nothing beyond: the part-covered row fades out over the empty sky.
        if (partialRow >= 0) {
            partial[3] *= cover
            put(partialRow, i, partial)
        }
    }
    return { width, height: out, rgba, anchorX: 0, anchorY: 0 }
}

function srgb(c: number): number {
    const v = clamp(c)
    return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
}
