/**
 * Renders the game's wooden bridge lying across each gap on the board, one image per gap, into
 * src/lib/images/bridges. The wooden piece is modelled from the rulebook's picture and lit alike at
 * every heading, seen as the board's tokens are: straight down, with height drawn up the board.
 *
 * Needs ImageMagick's `convert`, built with WebP, on the PATH.
 *
 *   node games/bridges-of-shangri-la-ui/scripts/render-bridges.mjs
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { BRIDGE_IMAGE_SIZE, spanHeading, spanKey, Spans } from '../src/lib/board/spans.ts'

const OUT = fileURLToPath(new URL('../src/lib/images/bridges/', import.meta.url))
const PIXELS_PER_UNIT = 2.5
const SAMPLES = 3

const HALF_LENGTH = 52
const HALF_WIDTH = 14
const EDGE = 1.5
const HEIGHT_DRAWN = 0.85
const APEX = 33

const ARC_FOOT = 38
const ARC_FOOT_HEIGHT = 17
const ARC_SAG = APEX - ARC_FOOT_HEIGHT
const ARC_RADIUS = (ARC_FOOT ** 2 + ARC_SAG ** 2) / (2 * ARC_SAG)
const OPENING = { halfWidth: 22, height: 21 }
const STEPS = [
    { to: -45, height: 6 },
    { to: -ARC_FOOT, height: 11.5 }
]

const LIGHT = normalized([-0.42, -0.5, 0.76])
const WOOD = [222, 173, 98]
const SHADOW_LIGHT = normalized([-0.22, -0.3, 0.93])
const SHADOW_OPACITY = 0.42

function normalized([x, y, z]) {
    const length = Math.hypot(x, y, z)
    return [x / length, y / length, z / length]
}

function profile() {
    const left = [[-HALF_LENGTH, 0]]
    let from = -HALF_LENGTH
    for (const { to, height } of STEPS) {
        left.push([from, height], [to, height])
        from = to
    }
    const outer = []
    for (let i = 0; i <= 32; i++) {
        const s = -ARC_FOOT + (2 * ARC_FOOT * i) / 32
        outer.push([s, APEX - ARC_RADIUS + Math.sqrt(ARC_RADIUS ** 2 - s ** 2)])
    }
    const right = left.map(([s, z]) => [-s, z]).toReversed()
    const opening = []
    for (let i = 0; i <= 28; i++) {
        const angle = (Math.PI * i) / 28
        opening.push([OPENING.halfWidth * Math.cos(angle), OPENING.height * Math.sin(angle)])
    }
    return [...left, ...outer, ...right, ...opening]
}

function polygonDistance(points, x, y) {
    let nearest = Infinity
    let inside = false
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [ax, ay] = points[i]
        const [bx, by] = points[j]
        const ex = bx - ax
        const ey = by - ay
        const along = Math.max(
            0,
            Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))
        )
        nearest = Math.min(nearest, Math.hypot(x - ax - ex * along, y - ay - ey * along))
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
    }
    return inside ? -nearest : nearest
}

const GRID = { x0: -80, y0: -30, step: 0.5, columns: 321, rows: 201 }
const points = profile()
const grid = new Float32Array(GRID.columns * GRID.rows)
for (let row = 0; row < GRID.rows; row++) {
    for (let column = 0; column < GRID.columns; column++) {
        grid[row * GRID.columns + column] = polygonDistance(
            points,
            GRID.x0 + column * GRID.step,
            GRID.y0 + row * GRID.step
        )
    }
}

function profileDistance(s, z) {
    const x = Math.max(0, Math.min(GRID.columns - 1.001, (s - GRID.x0) / GRID.step))
    const y = Math.max(0, Math.min(GRID.rows - 1.001, (z - GRID.y0) / GRID.step))
    const column = x | 0
    const row = y | 0
    const fx = x - column
    const fy = y - row
    const at = row * GRID.columns + column
    return (
        (grid[at] * (1 - fx) + grid[at + 1] * fx) * (1 - fy) +
        (grid[at + GRID.columns] * (1 - fx) + grid[at + GRID.columns + 1] * fx) * fy
    )
}

function bridgeDistance(s, w, z) {
    const across = profileDistance(s, z) + EDGE
    const deep = Math.abs(w) - HALF_WIDTH + EDGE
    return (
        Math.min(Math.max(across, deep), 0) +
        Math.hypot(Math.max(across, 0), Math.max(deep, 0)) -
        EDGE
    )
}

function bridgeAt(heading) {
    const cos = Math.cos(heading)
    const sin = Math.sin(heading)
    return (x, y, z) => bridgeDistance(x * cos + y * sin, -x * sin + y * cos, z)
}

function march(distance, [ox, oy, oz], [dx, dy, dz], far) {
    let t = 0
    for (let i = 0; i < 120 && t < far; i++) {
        const d = distance(ox + dx * t, oy + dy * t, oz + dz * t)
        if (d < 0.04) return t
        t += d * 0.9
    }
    return undefined
}

function openness(distance, [x, y, z], [dx, dy, dz], softness) {
    let open = 1
    let t = 1.2
    for (let i = 0; i < 40 && t < 130; i++) {
        const d = distance(x + dx * t, y + dy * t, z + dz * t)
        open = Math.min(open, (softness * d) / t)
        if (open < 0.01) return 0
        t += Math.max(0.6, d)
    }
    return Math.max(0, open)
}

function grain(s, w, z) {
    const ring = Math.sin(w * 1.1 + z * 0.75 + Math.sin(s * 0.05) * 1.6)
    const fine = Math.sin(w * 4.3 + z * 3.1 + Math.sin(s * 0.11 + w) * 1.2)
    return 1 + ring * 0.018 + fine * 0.012
}

function shade(distance, [x, y, z], heading) {
    const e = 0.18
    const normal = normalized([
        distance(x + e, y, z) - distance(x - e, y, z),
        distance(x, y + e, z) - distance(x, y - e, z),
        distance(x, y, z + e) - distance(x, y, z - e)
    ])
    const facing = Math.max(0, normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2])
    const start = [x + normal[0] * 0.5, y + normal[1] * 0.5, z + normal[2] * 0.5]
    const lit = facing * (0.25 + 0.75 * openness(distance, start, LIGHT, 7))
    let occluded = 0
    for (let i = 1; i <= 5; i++) {
        const reach = i * 2.2
        const d = distance(x + normal[0] * reach, y + normal[1] * reach, z + normal[2] * reach)
        occluded += Math.max(0, reach - d) / 2 ** i
    }
    const ambient =
        Math.max(0.35, 1 - occluded * 0.2) * (0.46 + 0.14 * normal[2] + 0.07 * normal[1])
    const cos = Math.cos(heading)
    const sin = Math.sin(heading)
    const light = (ambient + lit * 0.62) * grain(x * cos + y * sin, -x * sin + y * cos, z)
    const warm = [1, 0.985 - (1 - Math.min(1, light)) * 0.1, 0.97 - (1 - Math.min(1, light)) * 0.22]
    return WOOD.map((channel, i) => Math.min(255, channel * light * warm[i]))
}

function render(heading, { shadowed = true } = {}) {
    const size = Math.round(BRIDGE_IMAGE_SIZE * PIXELS_PER_UNIT)
    const rgba = Buffer.alloc(size * size * 4)
    const distance = bridgeAt(heading)
    const ray = normalized([0, -HEIGHT_DRAWN, -1])
    const top = APEX + 4
    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            const color = [0, 0, 0]
            let wood = 0
            let shadow = 0
            for (let i = 0; i < SAMPLES * SAMPLES; i++) {
                const x =
                    (px + ((i % SAMPLES) + 0.5) / SAMPLES) / PIXELS_PER_UNIT - BRIDGE_IMAGE_SIZE / 2
                const y =
                    (py + (((i / SAMPLES) | 0) + 0.5) / SAMPLES) / PIXELS_PER_UNIT -
                    BRIDGE_IMAGE_SIZE / 2
                const origin = [x, y + HEIGHT_DRAWN * top, top]
                const t = march(distance, origin, ray, top / -ray[2])
                if (t === undefined) {
                    if (shadowed) shadow += 1 - openness(distance, [x, y, 0.05], SHADOW_LIGHT, 5)
                } else {
                    const shaded = shade(
                        distance,
                        [origin[0], origin[1] + ray[1] * t, origin[2] + ray[2] * t],
                        heading
                    )
                    for (let c = 0; c < 3; c++) color[c] += shaded[c]
                    wood++
                }
            }
            const total = SAMPLES * SAMPLES
            const woodAlpha = wood / total
            const shadowAlpha = (shadow / total) * SHADOW_OPACITY
            const alpha = woodAlpha + shadowAlpha
            const at = (py * size + px) * 4
            for (let c = 0; c < 3; c++) {
                const ink = [22, 14, 34][c]
                rgba[at + c] = alpha > 0 ? (color[c] / total + ink * shadowAlpha) / alpha : 0
            }
            rgba[at + 3] = Math.min(255, alpha * 255)
        }
    }
    return { rgba, size }
}

mkdirSync(OUT, { recursive: true })
for (const span of Spans) {
    const { rgba, size } = render(spanHeading(span))
    const file = `${OUT}/bridge-${spanKey(span.villages)}.webp`
    execFileSync(
        'convert',
        ['-size', `${size}x${size}`, '-depth', '8', 'rgba:-', '-quality', '84', file],
        { input: rgba }
    )
    console.log(file)
}

const icon = render(0, { shadowed: false })
execFileSync(
    'convert',
    [
        ...['-size', `${icon.size}x${icon.size}`, '-depth', '8', 'rgba:-'],
        ...['-trim', '+repage', '-quality', '86', `${OUT}/../bridge-icon.webp`]
    ],
    { input: icon.rgba }
)
