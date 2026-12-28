// Cuts what is drawn on each goods chit out of its ground, for goods to lie on the map as things.
// Around each runs an ink line, and around that a light rim, to stand out on any terrain. Run it
// after changing a chit:
//   node scripts/cut-goods.mjs
import { mkdirSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const CHITS = fileURLToPath(new URL('../src/lib/images/goods/', import.meta.url))
const LOOSE = fileURLToPath(new URL('../src/lib/images/loose/', import.meta.url))

const READ = 256
const SIZE = 480
const WRITTEN = 160

// How far a color may be from the ground's to belong to it, and how small a speck is.
const GROUND = 60
const SPECK = 0.01

// Of the width of the picture: how much a thing fills, its longest side at most, and its edges.
const FILL = 0.7
const LONGEST = 0.86
const INK = 0.026
const RIM = 0.022
const INK_COLOR = [29, 23, 19]
const RIM_COLOR = [251, 245, 231]

const quad = (...corners) => corners.map(([x, y]) => [(x / 700) * READ, (y / 700) * READ])

// These have the color of their ground.
const DRAWN = {
    boards: [
        quad(
            [76, 45],
            [662, 68],
            [662, 215],
            [684, 218],
            [684, 366],
            [98, 336],
            [98, 192],
            [76, 190]
        ),
        quad([38, 360], [626, 391], [622, 541], [38, 506])
    ],
    pearl: [
        Array.from({ length: 60 }, (_, index) => {
            const angle = (index / 60) * 2 * Math.PI
            return [
                (0.533 + 0.309 * Math.cos(angle)) * READ,
                (0.479 + 0.309 * Math.sin(angle)) * READ
            ]
        })
    ]
}

// Degrees clockwise that set straight what is printed crooked on its chit.
const TURN = { boards: -2.6, stock: 1.7 }

function maskOfLoops(loops) {
    const isIn = (x, y) =>
        loops.some((loop) =>
            loop.reduce((inside, [ax, ay], at) => {
                const [bx, by] = loop[(at + 1) % loop.length]
                const crosses = ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax
                return crosses ? !inside : inside
            }, false)
        )
    return Uint8Array.from({ length: READ * READ }, (_, at) =>
        Number(isIn((at % READ) + 0.5, Math.floor(at / READ) + 0.5))
    )
}

function* around(at) {
    if (at % READ > 0) yield at - 1
    if (at % READ < READ - 1) yield at + 1
    if (at >= READ) yield at - READ
    if (at < READ * (READ - 1)) yield at + READ
}

function flood(starts, belongs) {
    const reached = new Uint8Array(READ * READ)
    const todo = starts.filter(belongs)
    for (const at of todo) reached[at] = 1
    for (let at = todo.pop(); at !== undefined; at = todo.pop()) {
        for (const next of around(at)) {
            if (reached[next] || !belongs(next)) continue
            reached[next] = 1
            todo.push(next)
        }
    }
    return reached
}

async function maskOfChit(path) {
    const data = await sharp(path).resize(READ, READ).removeAlpha().blur(2).raw().toBuffer()
    const colorAt = (at) => [...data.subarray(at * 3, at * 3 + 3)]
    const ring = (inset) =>
        Array.from({ length: READ - 2 * inset }, (_, step) => step + inset).flatMap((step) => [
            inset * READ + step,
            (READ - 1 - inset) * READ + step,
            step * READ + inset,
            step * READ + READ - 1 - inset
        ])
    const ground = [0, 1, 2].map((channel) => {
        const values = ring(6).map((at) => colorAt(at)[channel])
        return values.toSorted((a, b) => a - b)[values.length >> 1]
    })
    const isGround = (at) =>
        Math.hypot(...colorAt(at).map((value, channel) => value - ground[channel])) < GROUND
    const open = flood(ring(0), isGround)
    const mask = open.map((value) => 1 - value)
    const seen = new Uint8Array(READ * READ)
    for (const [at, value] of mask.entries()) {
        if (!value || seen[at]) continue
        const part = flood([at], (one) => mask[one] === 1)
        const isSpeck = part.reduce((sum, one) => sum + one, 0) < SPECK * READ * READ
        for (const [one, inPart] of part.entries()) {
            if (!inPart) continue
            seen[one] = 1
            if (isSpeck) mask[one] = 0
        }
    }
    return mask
}

function boxOf(mask) {
    const all = [...mask.keys()].filter((at) => mask[at])
    const xs = all.map((at) => at % READ)
    const ys = all.map((at) => Math.floor(at / READ))
    const least = (values) => values.reduce((a, b) => Math.min(a, b))
    const most = (values) => values.reduce((a, b) => Math.max(a, b))
    const [left, top] = [least(xs), least(ys)]
    return { left, top, width: most(xs) - left + 1, height: most(ys) - top + 1 }
}

// The distance of every point to the nearest one of the mask, exactly, along one axis at a time.
function distances(mask) {
    const far = 1e9
    const squares = Float64Array.from(mask, (value) => (value ? 0 : far))
    const along = (start, step) => {
        const line = Array.from({ length: SIZE }, (_, index) => squares[start + index * step])
        for (let at = 0; at < SIZE; at++) {
            let best = far
            for (let by = 0; by * by < best && by < 40; by++) {
                if (at >= by) best = Math.min(best, line[at - by] + by * by)
                if (at + by < SIZE) best = Math.min(best, line[at + by] + by * by)
            }
            squares[start + at * step] = best
        }
    }
    for (let row = 0; row < SIZE; row++) along(row * SIZE, 1)
    for (let column = 0; column < SIZE; column++) along(column, SIZE)
    return squares.map(Math.sqrt)
}

async function cut(name) {
    const path = `${CHITS}${name}.webp`
    const mask = DRAWN[name] ? maskOfLoops(DRAWN[name]) : await maskOfChit(path)
    const box = boxOf(mask)
    const scale =
        Math.min(
            FILL / Math.sqrt(box.width * box.height),
            LONGEST / Math.max(box.width, box.height)
        ) * SIZE
    const [width, height] = [Math.round(box.width * scale), Math.round(box.height * scale)]
    const placed = {
        left: Math.round((SIZE - width) / 2),
        top: Math.round((SIZE - height) / 2)
    }
    const lay = (picture) =>
        picture
            .extract(box)
            .resize(width, height, { fit: 'fill' })
            .extend({
                left: placed.left,
                top: placed.top,
                right: SIZE - width - placed.left,
                bottom: SIZE - height - placed.top,
                background: { r: 0, g: 0, b: 0, alpha: 1 }
            })
    const enlarged = await sharp(path).resize(READ, READ).removeAlpha().png().toBuffer()
    const art = await lay(sharp(enlarged)).removeAlpha().raw().toBuffer()
    const flat = Buffer.from(mask.map((value) => value * 255))
    const flatPicture = await sharp(flat, { raw: { width: READ, height: READ, channels: 1 } })
        .png()
        .toBuffer()
    const shape = await lay(sharp(flatPicture)).blur(3).extractChannel(0).raw().toBuffer()
    const distance = distances(shape.map((value) => (value > 110 ? 1 : 0)))
    const [ink, rim] = [INK * SIZE, (INK + RIM) * SIZE]
    const pixels = Buffer.alloc(SIZE * SIZE * 4)
    for (const [at, away] of distance.entries()) {
        const color =
            away === 0 ? art.subarray(at * 3, at * 3 + 3) : away <= ink ? INK_COLOR : RIM_COLOR
        pixels.set(color, at * 4)
        pixels[at * 4 + 3] = away <= rim ? 255 : 0
    }
    const thing = await sharp(pixels, { raw: { width: SIZE, height: SIZE, channels: 4 } })
        .rotate(TURN[name] ?? 0, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer()
    const { width: turned } = await sharp(thing).metadata()
    const spare = Math.floor((turned - SIZE) / 2)
    await sharp(thing)
        .extract({ left: spare, top: spare, width: SIZE, height: SIZE })
        .resize(WRITTEN, WRITTEN)
        .webp({ quality: 86, alphaQuality: 90 })
        .toFile(`${LOOSE}${name}.webp`)
}

mkdirSync(LOOSE, { recursive: true })
const names = readdirSync(CHITS).map((file) => file.slice(0, -'.webp'.length))
await Promise.all(names.map(cut))
