// Reads where the rivers run in the hex art, and writes what the board needs to know of each tile
// with a river: the outline of every bank and of the water, the spot on each bank for a building
// and the pockets round it for goods and transporters. Run it after changing the art:
//   node scripts/trace-rivers.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { format, resolveConfig } from 'prettier'
import sharp from 'sharp'

// The art, its middle at 0,0 in the output.
const W = 356
const H = 411
const SIDE_ANGLES = [0, 60, 120, 180, 240, 300]

// The sides each river flows through, E first and clockwise.
const RIVERS = {
    'desert-river-01': [[1, 3]],
    'desert-river-02': [[2, 3]],
    'mountain-river-01': [[0]],
    'mountain-river-02': [[0, 3]],
    'pasture-river-01': [[0, 3]],
    'pasture-river-02': [[0, 3]],
    'pasture-river-03': [[2, 3]],
    'pasture-river-04': [[1, 3, 5]],
    'pasture-river-05': [[0, 3, 5]],
    'pasture-river-06': [[1, 3]],
    'pasture-river-07': [[0, 3, 4]],
    'pasture-river-08': [[1, 3]],
    'pasture-river-09': [[1, 3]],
    'rock-river-01': [[1, 3]],
    'rock-river-02': [[2, 3]],
    'rock-river-03': [[0, 3]],
    'woods-river-01': [
        [3, 5],
        [0, 1]
    ],
    'woods-river-04': [[2, 3]],
    'woods-river-05': [[1, 3]],
    'woods-river-06': [[0, 3]]
}

const BUILDING = 62
const POCKET = { largest: 58, smallest: 34, most: 6 }
const MARGIN = 7

const radians = (degrees) => (degrees * Math.PI) / 180
const inHex = (x, y, inset = 0) =>
    SIDE_ANGLES.every(
        (angle) => x * Math.cos(radians(angle)) + y * Math.sin(radians(angle)) <= W / 2 - inset
    )

const index = (x, y) => Math.round(y + H / 2 - 0.5) * W + Math.round(x + W / 2)
const pointOf = (i) => [(i % W) - W / 2, Math.floor(i / W) - H / 2 + 0.5]

async function waterMask(name) {
    const file = fileURLToPath(new URL(`../src/lib/images/hexes/${name}.webp`, import.meta.url))
    const { data } = await sharp(readFileSync(file))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
    const blue = new Uint8Array(W * H)
    for (let i = 0; i < W * H; i++) {
        const [r, g, b] = data.subarray(i * 4, i * 4 + 3)
        if (b > r + 38 && b > g + 18 && b > 90) blue[i] = 1
    }
    return closed(blue, 7)
}

// Fills the glints and brush strokes in the water.
function closed(mask, radius) {
    const grown = distances(mask, 0).map((d) => (d <= radius ? 1 : 0))
    return distances(grown, 1).map((d) => (d > radius ? 1 : 0))
}

// For each pixel, how far the nearest one is that has not the value given (Felzenszwalb and
// Huttenlocher's distance transform, columns first and then rows).
function distances(mask, value) {
    const grid = Float64Array.from(mask, (cell) => (cell === value ? 1e12 : 0))
    for (let x = 0; x < W; x++) sweep(grid, x, W, H)
    for (let y = 0; y < H; y++) sweep(grid, y * W, 1, W)
    return grid.map(Math.sqrt)
}

function sweep(grid, offset, stride, length) {
    const values = Array.from({ length }, (_, i) => grid[offset + i * stride])
    const vertices = [0]
    const bounds = [-Infinity, Infinity]
    const meet = (a, b) => (values[a] + a * a - values[b] - b * b) / (2 * a - 2 * b)
    for (let i = 1; i < length; i++) {
        let last = vertices.length - 1
        while (last > 0 && meet(i, vertices[last]) <= bounds[last]) last -= 1
        const from = meet(i, vertices[last])
        const kept = from <= bounds[last] ? last : last + 1
        vertices.length = kept
        bounds.length = kept
        vertices.push(i)
        bounds.push(kept === 0 ? -Infinity : from, Infinity)
    }
    for (let i = 0, k = 0; i < length; i++) {
        while (bounds[k + 1] < i) k += 1
        grid[offset + i * stride] = (i - vertices[k]) ** 2 + values[vertices[k]]
    }
}

// The land the water leaves. Near the edge of the tile the art fades, so the regions are found a
// little inside and grow out from there, all at once.
function regions(water) {
    const EDGE = 6
    const label = new Uint8Array(W * H)
    const grow = (open, inset) => {
        for (const i of open) {
            for (const next of [i - 1, i + 1, i - W, i + W]) {
                if (next < 0 || next >= W * H || label[next] || water[next]) continue
                if (!inHex(...pointOf(next), inset)) continue
                label[next] = label[i]
                open.push(next)
            }
        }
        return open
    }
    const found = []
    for (let start = 0; start < W * H; start++) {
        if (label[start] || water[start] || !inHex(...pointOf(start), EDGE)) continue
        label[start] = found.length + 1
        const open = grow([start], EDGE)
        if (open.length > 900) found.push(open)
        else for (const i of open) label[i] = 255
    }
    grow(found.flat(), 0)
    return found.map((_, i) => Uint8Array.from(label, (cell) => (cell === i + 1 ? 1 : 0)))
}

// The outline of a region, by walking round it.
function outline(mask) {
    const cell = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x] === 1
    const first = mask.indexOf(1)
    let [x, y] = [first % W, Math.floor(first / W)]
    const begin = [x, y]
    let heading = 0
    const points = []
    const STEPS = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1]
    ]
    // The two pixels ahead of a corner, left and right of the way.
    const ahead = {
        0: [
            [0, -1],
            [0, 0]
        ],
        1: [
            [0, 0],
            [-1, 0]
        ],
        2: [
            [-1, 0],
            [-1, -1]
        ],
        3: [
            [-1, -1],
            [0, -1]
        ]
    }
    do {
        points.push([x, y])
        const [left, right] = ahead[heading].map(([dx, dy]) => cell(x + dx, y + dy))
        if (left) heading = (heading + 3) % 4
        else if (!right) heading = (heading + 1) % 4
        x += STEPS[heading][0]
        y += STEPS[heading][1]
    } while (x !== begin[0] || y !== begin[1])
    return points.map(([px, py]) => [px - W / 2, py - H / 2])
}

function simplified(points, tolerance) {
    if (points.length < 3) return points
    const [a, b] = [points[0], points[points.length - 1]]
    let far = 0
    let split = 0
    points.forEach(([x, y], i) => {
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
        const length = Math.hypot(dx, dy)
        const off =
            length === 0
                ? Math.hypot(x - a[0], y - a[1])
                : Math.abs(dx * (y - a[1]) - dy * (x - a[0])) / length
        if (off > far) [far, split] = [off, i]
    })
    if (far <= tolerance) return [a, b]
    return [
        ...simplified(points.slice(0, split + 1), tolerance).slice(0, -1),
        ...simplified(points.slice(split), tolerance)
    ]
}

function halvesOf(mask) {
    return SIDE_ANGLES.flatMap((angle, side) =>
        [-1, 1].flatMap((direction, half) => {
            const x = Math.cos(radians(angle)) * (W / 2 - 6)
            const y = Math.sin(radians(angle)) * (W / 2 - 6)
            const along = 72 * direction
            const point = [
                x - Math.sin(radians(angle)) * along,
                y + Math.cos(radians(angle)) * along
            ]
            return mask[index(...point)] ? [side * 2 + half] : []
        })
    )
}

function clearance(mask) {
    const inside = distances(mask, 1)
    const toEdge = (x, y) =>
        W / 2 -
        Math.max(
            ...SIDE_ANGLES.map(
                (angle) => x * Math.cos(radians(angle)) + y * Math.sin(radians(angle))
            )
        )
    return (x, y) => Math.min(inside[index(x, y)], toEdge(x, y))
}

const rounded = ([x, y]) => [Math.round(x), Math.round(y)]

// The middle of the bank, or on a small one wherever a building and a pocket both fit.
function siteOn(free, points, best) {
    const middle = best((x, y) => Math.min(free(x, y) - 4, BUILDING) - Math.hypot(x, y) * 0.06)
    const roomy = (site, size) =>
        points.reduce(
            (most, [x, y]) =>
                Math.max(
                    most,
                    Math.min(
                        free(x, y) - MARGIN,
                        Math.hypot(x - site[0], y - site[1]) - size * 0.98
                    )
                ),
            0
        )
    if (roomy(middle, BUILDING) >= POCKET.smallest + 4) return { site: middle, size: BUILDING }
    const fits = [54, 46, 40].flatMap((size) => {
        const sites = points.filter(([x, y]) => x % 8 === 0 && y % 8 === 0 && free(x, y) >= size)
        return sites.map((site) => ({ site, size, room: roomy(site, size) }))
    })
    const wanted = fits.find(({ room }) => room >= POCKET.smallest + 2)
    return wanted ?? fits.reduce((a, b) => (b.room > a.room ? b : a), { ...fits[0], room: 0 })
}

function spots(mask) {
    const free = clearance(mask)
    const points = []
    for (let y = -196; y <= 196; y += 4) {
        for (let x = -172; x <= 172; x += 4) if (mask[index(x, y)]) points.push([x, y])
    }
    const best = (score) => {
        const scores = points.map((point) => score(...point))
        return points[scores.indexOf(scores.reduce((a, b) => Math.max(a, b)))]
    }
    const { site, size } = siteOn(free, points, best)
    const roads = halvesOf(mask).map((half) => {
        const angle = radians(SIDE_ANGLES[Math.floor(half / 2)])
        return [Math.cos(angle) * (W / 2), Math.sin(angle) * (W / 2)]
    })
    const toRoad = (x, y) =>
        Math.min(
            ...roads.map(([ex, ey]) => {
                const [dx, dy] = [ex - site[0], ey - site[1]]
                const along = Math.max(
                    0,
                    Math.min(1, ((x - site[0]) * dx + (y - site[1]) * dy) / (dx * dx + dy * dy))
                )
                return Math.hypot(x - site[0] - along * dx, y - site[1] - along * dy)
            })
        )
    const pockets = []
    const room = (x, y, weight) =>
        Math.min(
            free(x, y) - MARGIN,
            Math.hypot(x - site[0], y - site[1]) - size * 0.98,
            toRoad(x, y) + weight,
            POCKET.largest,
            ...pockets.map(([px, py, r]) => Math.hypot(x - px, y - py) - r)
        )
    for (const weight of [4, 200]) {
        while (pockets.length < POCKET.most) {
            const [x, y] = best((px, py) => room(px, py, weight) - Math.hypot(px, py) * 0.01)
            const radius = room(x, y, weight)
            if (radius < POCKET.smallest) break
            pockets.push([x, y, Math.round(radius)])
        }
    }
    return { site: [...rounded(site), Math.round(size)], pockets }
}

// Where boats lie on a river, the best place first: halfway, and then nearer to its ends.
function moorings(water, sides) {
    const depth = distances(water, 1)
    const ends = sides.map((side) => {
        const angle = radians(SIDE_ANGLES[side])
        return [Math.cos(angle) * (W / 2 - 12), Math.sin(angle) * (W / 2 - 12)]
    })
    const wet = (point) => {
        let nearest = point
        let least = Infinity
        for (let i = 0; i < W * H; i++) {
            if (!water[i] || depth[i] < 6) continue
            const [x, y] = pointOf(i)
            const far = Math.hypot(x - point[0], y - point[1]) - depth[i] * 0.4
            if (far < least) [least, nearest] = [far, [x, y]]
        }
        return nearest
    }
    if (ends.length === 1) return [[ends[0][0] * 0.62, ends[0][1] * 0.62]].map(wet)
    if (ends.length === 3) {
        const hub = wet([0, 0])
        return [hub, ...ends.map(([x, y]) => wet([(x + hub[0]) / 2, (y + hub[1]) / 2]))]
    }
    const course = courseOf(water, depth, wet(ends[0]), wet(ends[1]))
    return [0.5, 0.2, 0.8].map((part) => course[Math.round(part * (course.length - 1))])
}

// The shortest way through the water that keeps off its banks.
function courseOf(water, depth, start, end) {
    const STEP = 4
    const snap = ([x, y]) => [Math.round(x / STEP) * STEP, Math.round(y / STEP) * STEP]
    const key = ([x, y]) => `${x},${y}`
    const goal = key(snap(end))
    const best = new Map([[key(snap(start)), { cost: 0, point: snap(start) }]])
    const open = [best.get(key(snap(start)))]
    while (open.length > 0) {
        open.sort((a, b) => b.cost - a.cost)
        const from = open.pop()
        if (key(from.point) === goal) {
            const course = []
            for (let at = from; at; at = at.before) course.unshift(at.point)
            return course
        }
        for (const [dx, dy] of [-STEP, 0, STEP].flatMap((x) =>
            [-STEP, 0, STEP].map((y) => [x, y])
        )) {
            const point = [from.point[0] + dx, from.point[1] + dy]
            const i = index(...point)
            if (!water[i]) continue
            const cost = from.cost + Math.hypot(dx, dy) * (1 + Math.max(0, 16 - depth[i]) ** 2 / 20)
            if (cost >= (best.get(key(point))?.cost ?? Infinity)) continue
            const reached = { cost, point, before: from }
            best.set(key(point), reached)
            open.push(reached)
        }
    }
    throw new Error('The river does not reach the other side')
}

function wetOutline(water, [side]) {
    const angle = radians(SIDE_ANGLES[side])
    const mask = new Uint8Array(W * H)
    const inside = (i) => water[i] && inHex(...pointOf(i))
    const from = [Math.cos(angle) * (W / 2 - 14), Math.sin(angle) * (W / 2 - 14)]
    const open = []
    for (let i = 0; i < W * H && open.length === 0; i++) {
        const [x, y] = pointOf(i)
        if (inside(i) && Math.hypot(x - from[0], y - from[1]) < 12) open.push(i)
    }
    for (const i of open) mask[i] = 1
    for (const i of open) {
        for (const next of [i - 1, i + 1, i - W, i + W]) {
            if (next < 0 || next >= W * H || mask[next] || !inside(next)) continue
            mask[next] = 1
            open.push(next)
        }
    }
    return pathOf(simplified(outline(mask), 1.6))
}

const pathOf = (points) => points.map((point) => rounded(point).join(',')).join(' ')

const shapes = {}
for (const [name, rivers] of Object.entries(RIVERS)) {
    const water = await waterMask(name)
    const banks = regions(water).map((mask) => ({
        halves: halvesOf(mask),
        outline: pathOf(simplified(outline(mask), 1.6)),
        ...spots(mask)
    }))
    shapes[name] = {
        banks: banks.toSorted((a, b) => a.halves[0] - b.halves[0]),
        waters: rivers.map((sides) => ({
            sides,
            outline: wetOutline(water, sides),
            moorings: moorings(water, sides).map(rounded)
        }))
    }
}

const out = fileURLToPath(new URL('../src/lib/map/riverShapes.json', import.meta.url))
const config = await resolveConfig(out)
writeFileSync(out, await format(JSON.stringify(shapes), { ...config, parser: 'json' }))
