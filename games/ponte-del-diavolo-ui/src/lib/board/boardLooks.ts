// The board's pictures, drawn by the /looks page for scripts/render-looks.mjs to save, as the
// tiles' are: the lagoon's water, the coping round it and the faces of its walls. Each is drawn
// square to the screen, with the sun where it always stands, so one picture serves every way the
// board is turned. Rerun `pnpm run render-looks` after changing any of them.
import type { Vec } from './pieces.js'
import { RIM_WIDTH } from './view.js'
import {
    chips,
    clamp,
    erosion,
    fractal,
    linear,
    mix,
    noise2,
    pitDepth,
    roughness,
    smoothstep,
    srgb,
    tint,
    turned,
    type Rgb
} from './stoneTexture.js'
import { seeded } from './tileLooks.js'

export type Picture = { data: Uint8ClampedArray; width: number; height: number }

const WHITE: Rgb = [1, 1, 1]
const BLACK: Rgb = [0, 0, 0]

function picture(width: number, height: number, pixel: (i: number, j: number) => [Rgb, number]) {
    const data = new Uint8ClampedArray(width * height * 4)
    for (let j = 0; j < height; j++) {
        for (let i = 0; i < width; i++) {
            const [color, alpha] = pixel(i, j)
            const at = (j * width + i) * 4
            data[at] = srgb(color[0]) * 255
            data[at + 1] = srgb(color[1]) * 255
            data[at + 2] = srgb(color[2]) * 255
            data[at + 3] = alpha * 255
        }
    }
    return { data, width, height }
}

// The sun as the screen sees it: to the left and beyond the board, whichever way it is turned.
// x runs right and y towards you, as the pictures do.
export const SCREEN_SUN: Vec = (() => {
    const length = Math.hypot(0.45, 0.35, 0.82)
    return { x: -0.45 / length, y: -0.35 / length, z: 0.82 / length }
})()

function shade(base: Rgb, normal: Vec, light: Vec, occlusion: number): Rgb {
    const length = Math.hypot(normal.x, normal.y, normal.z)
    const diffuse = (normal.x * light.x + normal.y * light.y + normal.z * light.z) / length
    const s = diffuse / light.z - 1 - occlusion * 0.12
    return s >= 0
        ? mix(base, WHITE, Math.min(0.6, s * 0.55))
        : mix(base, [base[0] * 0.35, base[1] * 0.33, base[2] * 0.32], Math.min(1, -s * 0.9))
}

// The lagoon, as Mexica's lake: a broad swell and slow waves bent by a warp, with a faint pale
// line where it meets the walls. A strip along the walls is a little clear, so the wall's foot
// shows through it.
const WATER_PX = 64
const WATER = { deep: '#5f9e9a', open: '#7fb8b0', shallow: '#a8d2c8' }
const CLEAR = 0.06
const CLEAR_ALPHA = 0.82
export function drawWater(n: number): Picture {
    const [deep, open, shallow] = [WATER.deep, WATER.open, WATER.shallow].map(linear)
    const swell = fractal(noise2(5), 4)
    const warp = fractal(noise2(41), 3)
    const size = n * WATER_PX
    return picture(size, size, (i, j) => {
        const sx = (i + 0.5) / WATER_PX
        const sy = (j + 0.5) / WATER_PX
        const x = sx * 40
        const y = sy * 40
        let color = mix(mix(deep, open, swell(x * 0.01, y * 0.01)), shallow, 0.3)
        const bend = (warp(x * 0.015, y * 0.015) - 0.5) * 10
        const wave = Math.sin(y * 0.12 + x * 0.02 + bend)
        color = mix(color, WHITE, smoothstep(0.7, 1, wave) * 0.05)
        color = mix(color, BLACK, smoothstep(-0.7, -1, wave) * 0.04)
        const edge = Math.min(sx, sy, n - sx, n - sy)
        const line = (1 - smoothstep(0.004, 0.014, edge)) * 0.3
        return [mix(color, WHITE, line), edge < CLEAR ? Math.max(CLEAR_ALPHA, line) : 1]
    })
}

// Grey masegno coping round the walls' top, RIM_WIDTH wide: one slab to a square, its joints on
// the grid's lines, a block at each corner, every edge worn round. The picture spans the board
// and its coping, clear inside.
const COPING_PX = 128
const MASEGNO = { light: linear('#a19e97'), dark: linear('#86837c'), joint: linear('#5f5c56') }
export function drawCoping(n: number): Picture {
    const r = RIM_WIDTH
    const size = Math.round((n + 2 * r) * COPING_PX)
    const slab = (x: number, y: number) => {
        const cornerX = x < 0 || x > n
        const cornerY = y < 0 || y > n
        if (cornerX && cornerY) {
            const ax = x < 0 ? x + r : x - n
            const ay = y < 0 ? y + r : y - n
            return {
                id: (x < 0 ? 1 : 2) * 7 + (y < 0 ? 1 : 2),
                inside: Math.min(ax, r - ax, ay, r - ay)
            }
        }
        const along = cornerY ? x : y
        const k = Math.min(n - 1, Math.max(0, Math.floor(along)))
        const across = cornerY ? y : x
        const a = across < 0 ? across + r : across - n
        return {
            id: (cornerY ? 100 : 200) + k + (across < 0 ? 0 : 50),
            inside: Math.min(along - k, k + 1 - along, a, r - a)
        }
    }
    const joint = 0.008
    const height = (x: number, y: number) => {
        const { id, inside } = slab(x, y)
        if (inside < joint) return -0.012
        const round = 0.03 * (1 + 0.7 * (chips(x * 9, y * 9) - 0.4))
        const t = clamp((round - (inside - joint)) / round)
        const sink = seeded(id * 31 + 7)() * 0.003
        return (
            (turned(roughness, x * 20, y * 20) - 0.5) * 0.005 -
            pitDepth(x, y, 1.3) -
            smoothstep(0.45, 0.8, turned(erosion, x * 4.5, y * 4.5)) * 0.01 -
            round * (1 - Math.sqrt(Math.max(0, 1 - t * t))) -
            sink
        )
    }
    const step = 1 / COPING_PX
    return picture(size, size, (i, j) => {
        const x = (i + 0.5) * step - r
        const y = (j + 0.5) * step - r
        if (x > 0 && x < n && y > 0 && y < n) return [BLACK, 0]
        const { id, inside } = slab(x, y)
        if (inside < joint) return [MASEGNO.joint, 1]
        const draw = seeded(id * 7919 + 3)
        const base0 = mix(MASEGNO.light, MASEGNO.dark, 0.1 + draw() * 0.5)
        const t = (tint(x * 8, y * 8) - 0.5) * 0.1
        const base = mix(base0, t > 0 ? WHITE : BLACK, Math.abs(t))
        const hx = (height(x + step, y) - height(x - step, y)) / (2 * step)
        const hy = (height(x, y + step) - height(x, y - step)) / (2 * step)
        const occlusion = Math.min(1, pitDepth(x, y, 1.3) / 0.006)
        return [shade(base, { x: -hx, y: -hy, z: 1 }, SCREEN_SUN, occlusion), 1]
    })
}

// A wall's face seen straight on, `length` along and `height` from its top down, in squares:
// weathered grey ashlar in the shade, as the sun is beyond the board. Courses of uneven height
// and blocks of uneven length, each block rough and pitted, its edges worn round and chipped,
// the mortar sunk between them; rain has streaked the face below the coping. It is lit only by
// the sky, from above and a little to the left. A face standing in the water is wet and stained
// a little above the water line, `wetFrom` down from its top.
const FACE_PX = 128
const ASHLAR = ['#a3a099', '#97948d', '#adaaa2', '#9c978f', '#a8a59e', '#928d84'].map(linear)
const MORTAR = linear('#77736b')
const STAIN = linear('#3e4a36')
const GRIME = linear('#4a4740')
const SKY: Vec = (() => {
    const length = Math.hypot(0.25, 0.7, 0.65)
    return { x: -0.25 / length, y: 0.7 / length, z: 0.65 / length }
})()
const streaks = fractal(noise2(53), 3)
export function drawFace(length: number, height: number, wetFrom?: number): Picture {
    const width = Math.round(length * FACE_PX)
    const rows = Math.round(height * FACE_PX)
    const joint = 0.007
    // The courses, top down: each its height and the shift of its blocks along.
    const courses: { top: number; bottom: number; shift: number }[] = []
    const draw = seeded(Math.round(height * 1000) + 61)
    for (let top = 0; top < height + 0.01;) {
        const bottom = top + 0.12 + draw() * 0.07
        courses.push({ top, bottom, shift: draw() * 2 })
        top = bottom
    }
    // The block under a point: its number, where within it the point lies, and how far inside
    // its edges.
    const blockAt = (s: number, d: number) => {
        const row = Math.max(
            0,
            courses.findIndex((c) => d < c.bottom)
        )
        const course = courses[row] ?? courses.at(-1)!
        // Blocks 0.28 to 0.6 long, laid from a shifted start.
        let at = -course.shift
        let k = 0
        const next = seeded(row * 977 + 13)
        let end = at + 0.28 + next() * 0.32
        while (end <= s) {
            at = end
            k += 1
            end = at + 0.28 + next() * 0.32
        }
        const inside = Math.min(s - at, end - s, d - course.top, course.bottom - d)
        return {
            id: row * 1000 + k,
            inside,
            a: (s - at) / (end - at),
            b: (d - course.top) / (course.bottom - course.top)
        }
    }
    const surface = (s: number, d: number) => {
        const block = blockAt(s, d)
        const rough = (turned(roughness, s * 22, d * 22) - 0.5) * 0.005
        // Bites out of the edges, deeper here and there.
        const bite = smoothstep(0.55, 0.8, chips(s * 11 + 40, d * 11)) * 0.02
        const inside = block.inside - joint - bite
        if (inside < 0) return { block, height: -0.012 + rough * 0.5, mortar: true }
        const round = 0.022 * (1 + 0.7 * (chips(s * 9, d * 9) - 0.4))
        const t = clamp((round - inside) / round)
        const lean = seeded(block.id * 31 + 7)
        const tilt = ((lean() - 0.5) * block.a + (lean() - 0.5) * block.b) * 0.004
        return {
            block,
            height:
                rough +
                tilt -
                pitDepth(s, d, 1.3) -
                smoothstep(0.45, 0.8, turned(erosion, s * 4.5, d * 4.5)) * 0.01 -
                round * (1 - Math.sqrt(Math.max(0, 1 - t * t))),
            mortar: false
        }
    }
    const step = 1 / FACE_PX
    return picture(width, rows, (i, j) => {
        const s = (i + 0.5) * step
        const d = (j + 0.5) * step
        const here = surface(s, d)
        // The face's slope along it, and up it.
        const hs = (surface(s + step, d).height - surface(s - step, d).height) / (2 * step)
        const hu = (surface(s, d - step).height - surface(s, d + step).height) / (2 * step)
        const lengthN = Math.hypot(hs, hu, 1)
        const lit = (-hs * SKY.x - hu * SKY.y + SKY.z) / lengthN / SKY.z
        let color: Rgb
        if (here.mortar) color = MORTAR
        else {
            const pick = seeded(here.block.id * 7919 + 11)
            color = ASHLAR[Math.floor(pick() * ASHLAR.length)]
            const t = (tint(s * 9, d * 9) - 0.5) * 0.16
            color = mix(color, t > 0 ? WHITE : BLACK, Math.abs(t))
        }
        const occlusion = here.mortar ? 0.5 : Math.min(1, pitDepth(s, d, 1.3) / 0.006)
        const light = 0.62 * (1 + (lit - 1) * 0.9) * (1 - occlusion * 0.25)
        color = [color[0] * light, color[1] * light, color[2] * light]
        // Rain run off the coping: dark streaks fading down the face.
        const streak = smoothstep(0.5, 0.75, streaks(s * 14, d * 1.2))
        color = mix(color, GRIME, streak * (1 - smoothstep(0, 0.35, d)) * 0.35)
        if (wetFrom !== undefined) {
            const above = wetFrom - d
            const reach = 0.03 + (chips(s * 6, 0) - 0.5) * 0.02
            color = mix(color, STAIN, (1 - smoothstep(0, reach, above)) * 0.7)
        }
        return [color, 1]
    })
}
