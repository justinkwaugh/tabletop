import type { Point } from '@tabletop/common'
import {
    type BoardView,
    fx,
    plasticColor,
    project,
    PYRAMID_BASE,
    type PyramidColor
} from '@tabletop/card-territory-ui'
import { SAND } from '$lib/model/badgeInks.js'
import { type Body, edgeColor, tallOf } from './body.js'

// What comes of a pyramid, or a storey of one, brought down: its walls' blocks, and the dust.

const { easeIn, easeOut, midpoint, placer, polygon, seeded, swell, through } = fx

export const blockInks = (color: PyramidColor) => ({
    blockUnder: { fill: edgeColor(color) },
    blockShade: { fill: plasticColor(color, 'deep'), stroke: edgeColor(color), width: 0.7 },
    blockLit: { fill: plasticColor(color, 'body'), stroke: edgeColor(color), width: 0.7 }
})
export const DUST_INKS = { dust: { fill: '#b9a273' }, dustLit: { fill: SAND.pale } }

type WallPoint = { foot: Point; spot: Point; z: number }

// The walls turned to the viewer: whether the light falls on each, and where on the screen the point
// `u` along it at a height is, and the table under it.
function wallsOf(body: Body, view: BoardView) {
    return [0, 1, 2, 3]
        .map((wall) => ({ wall, faces: body.yaw + ((wall + 1) * Math.PI) / 2 }))
        .filter(({ faces }) => view.flat || Math.sin(faces) < 0)
        .map(({ wall, faces }) => ({
            lit: view.flat ? Math.sin(faces) > 0.3 || Math.cos(faces) >= 0 : Math.cos(faces) < 0,
            at(u: number, z: number): WallPoint {
                const far = (PYRAMID_BASE[body.size] / 2) * (1 - z / tallOf(body)) * Math.SQRT2
                const turn = body.yaw + Math.PI / 4 + (wall * Math.PI) / 2
                const [from, to] = [turn, turn + Math.PI / 2]
                const x = far * (Math.cos(from) + (Math.cos(to) - Math.cos(from)) * u)
                const y = far * (Math.sin(from) + (Math.sin(to) - Math.sin(from)) * u)
                const onBoard = (height: number): Point => {
                    const spot = project(view, [x, y, height])
                    return {
                        x: body.at.x + spot.x * body.scale,
                        y: body.at.y + spot.y * body.scale
                    }
                }
                return { foot: onBoard(0), spot: onBoard(z), z }
            }
        }))
}

const GRAVITY = 1000
const HOP = 0.16
type Blocks = { lit: string; shade: string; under: string }

// The part of a pyramid between two heights broken into blocks, thrown out, `push` more to one side,
// and falling to the table, where they hop once and slide to rest. `fallen` is how far the pyramid
// had come down by then.
export function blocksOf(
    body: Body,
    view: BoardView,
    {
        low,
        high,
        push,
        seed,
        fallen = 0
    }: {
        low: number
        high: number
        push: number
        seed: number
        fallen?: number
    }
): (since: number, life: number) => Blocks {
    const random = seeded(seed + body.pieceId * 31 + Math.round(low))
    const rows = Math.max(2, Math.round((high - low) / 12))
    const wide = PYRAMID_BASE[body.size] * (1 - (low + high) / 2 / tallOf(body))
    const columns = Math.max(2, Math.round(wide / 11))
    // A line of a wall between blocks, a little out of true but at the wall's own edges.
    const line = (index: number, count: number, out: number) =>
        (index + (index > 0 && index < count ? (random() - 0.5) * out : 0)) / count
    const blockOf = (lit: boolean, a: WallPoint, b: WallPoint, c: WallPoint, d: WallPoint) => {
        const corners = [a, b, c, d]
        const middle = midpoint(midpoint(a.spot, b.spot), midpoint(c.spot, d.spot))
        const foot = midpoint(midpoint(a.foot, b.foot), midpoint(c.foot, d.foot))
        // From straight above a wall is all but edge on: its blocks are shown their size.
        const points = view.flat
            ? FROM_ABOVE.map(([x, y]) => ({
                  x: x * (3.4 + 1.6 * random()),
                  y: y * (3 + 1.4 * random())
              }))
            : corners.map(({ spot }) => ({ x: spot.x - middle.x, y: spot.y - middle.y }))
        return {
            lit,
            points,
            foot: { x: middle.x, y: foot.y },
            z: ((a.z + b.z + c.z + d.z) / 4 - fallen) * body.scale,
            vx: (middle.x - body.at.x) * (1.6 + 2 * random()) + push * (0.5 + 0.7 * random()),
            vy: (random() - 0.3) * 80,
            vz: 40 + 130 * random(),
            spin: (random() - 0.5) * 12 + Math.sign(push) * 5,
            life: 0.75 + 0.25 * random()
        }
    }
    const blocks = wallsOf(body, view).flatMap(({ lit, at }) => {
        const grid = Array.from({ length: rows + 1 }, (_, row) =>
            Array.from({ length: columns + 1 }, (_, column) => {
                const u = line(column, columns, 0.55)
                return at(u, low + (high - low) * line(row, rows, 0.5))
            })
        )
        return grid.flatMap((lower, row) =>
            lower.flatMap((a, column) => {
                const upper = grid[row + 1]
                const [b, c, d] = [lower[column + 1], upper?.[column + 1], upper?.[column]]
                return b && c && d ? [blockOf(lit, a, b, c, d)] : []
            })
        )
    })
    return (since, life) => {
        const drawn = { lit: '', shade: '', under: '' }
        if (since <= 0) return drawn
        for (const block of blocks) {
            const share = since / (life * block.life)
            if (share >= 1) continue
            const lands = (block.vz + Math.sqrt(block.vz ** 2 + 2 * GRAVITY * block.z)) / GRAVITY
            const flown = Math.min(since, lands)
            const after = Math.max(0, since - lands)
            const settling = 1 - Math.exp(-7 * after)
            const z =
                since < lands
                    ? block.z + block.vz * flown - 0.5 * GRAVITY * flown * flown
                    : after < HOP
                      ? 9 * swell(after / HOP)
                      : 0
            const slid = flown + 0.12 * settling
            const spot = {
                x: block.foot.x + block.vx * slid,
                y: block.foot.y + block.vy * slid * view.tilt - z * Math.max(0.3, view.rise)
            }
            const size = 1 - easeIn(through(share, 0.6, 0.4))
            const place = placer(spot, block.spin * (flown + 0.1 * settling), size)
            const corners = block.points.map(({ x, y }) => place(x, y))
            drawn[block.lit ? 'lit' : 'shade'] += polygon(corners)
            // Its other side, a little under it.
            drawn.under += polygon(
                corners.map(({ x, y }) => ({ x: x + 1.2 * size, y: y + 2.6 * size }))
            )
        }
        return drawn
    }
}
const FROM_ABOVE = [
    [-1, -1],
    [1, -0.8],
    [0.9, 1],
    [-0.8, 0.9]
] as const

// A bank of dust rolling out round a foot, `age` of the way through its life: puffs heaped over one
// another, the far ones first, thinning from the outside in. Kept `low`, it stays before the foot, so
// what still stands shows over it.
export function dustOf(
    at: Point,
    view: BoardView,
    age: number,
    {
        reach,
        count,
        seed,
        size = 1,
        low = false
    }: {
        reach: number
        count: number
        seed: number
        size?: number
        low?: boolean
    }
): { dark: string; lit: string } {
    let [dark, lit] = ['', '']
    if (age <= 0 || age >= 1) return { dark, lit }
    const random = seeded(seed)
    const nearest = low ? at.y - 5 + 14 * (1 - size) : -Infinity
    const puffs = Array.from({ length: count * 2 }, (_, index) => {
        const angle = ((index + 0.8 * random()) / count) * Math.PI * 2
        const out = index % 2 ? 0.35 + 0.35 * random() : 0.85 + 0.25 * random()
        const [big, high, lasts] = [random(), random(), 0.7 + 0.3 * random()]
        const far = reach * out * (0.7 + 0.55 * easeOut(age))
        const u = Math.min(1, age / lasts)
        const thins = 1 - easeIn(Math.max(0, u * 1.5 - 0.5))
        return {
            x: at.x + Math.cos(angle) * far,
            y: at.y + Math.sin(angle) * far * view.tilt - (3 + 9 * high) * size * easeOut(age),
            r: (6 + 7 * big) * size * easeOut(Math.min(1, u * 5)) * thins
        }
    })
    for (const { x, y, r } of puffs.toSorted((a, b) => a.y - b.y)) {
        if (y <= nearest) continue
        dark += fx.dot(x, y, r)
        if (r > 2) lit += fx.dot(x - r * 0.12, y - r * 0.2, r * 0.8)
    }
    return { dark, lit }
}
