import type { Square } from '@tabletop/ponte-del-diavolo'
import { BoardView, CELL, pathOf, TILE_HEIGHT, type Point } from './view.js'

// A tile fills its square but for this much all round, as a share of the square.
export const TILE_INSET = 0.055

// A tile seen from the view: its top face, and the side facing the viewer.
export type TileShape = { top: string; front: string; outline: string }

export function tileShape(view: BoardView, square: Square, inset = TILE_INSET): TileShape {
    const ground = view.squareCorners(square, inset, 0)
    const top = view.squareCorners(square, inset, TILE_HEIGHT)
    // Each side of the square is level on screen, so the nearest is the one lowest down.
    const order = [0, 1, 2, 3].sort((a, b) => ground[b].y - ground[a].y)
    const near = [order[0], order[1]].sort((a, b) => ground[a].x - ground[b].x)
    const front = view.flat
        ? ''
        : pathOf([ground[near[0]], ground[near[1]], top[near[1]], top[near[0]]])
    const far = [0, 1, 2, 3].filter((index) => !near.includes(index))
    const silhouette = view.flat
        ? top
        : [ground[near[0]], ground[near[1]], top[near[1]], ...far.map((i) => top[i]), top[near[0]]]
    return { top: pathOf(top), front, outline: pathOf(convexHull(silhouette)) }
}

// The shadow a tile casts on the water round it.
export function tileShadow(view: BoardView, square: Square, inset = TILE_INSET): string {
    const light = lightOf(view)
    const { column, row } = square
    const corners = [
        [column + inset, row + inset],
        [column + 1 - inset, row + inset],
        [column + 1 - inset, row + 1 - inset],
        [column + inset, row + 1 - inset]
    ]
    const shift = { x: (-light.x / light.z) * TILE_HEIGHT, y: (-light.y / light.z) * TILE_HEIGHT }
    const points = corners.flatMap(([x, y]) => [view.at(x, y), view.at(x + shift.x, y + shift.y)])
    return pathOf(convexHull(points))
}

// The outline of a tile's top face drawn `inset` squares in, for marks on it.
export function tileTopPath(view: BoardView, square: Square, inset: number): string {
    return pathOf(view.squareCorners(square, inset, TILE_HEIGHT))
}

function convexHull(points: readonly Point[]): Point[] {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
    const cross = (o: Point, a: Point, b: Point) =>
        (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
    const lower: Point[] = []
    for (const p of sorted) {
        while (lower.length >= 2 && cross(lower.at(-2)!, lower.at(-1)!, p) <= 0) lower.pop()
        lower.push(p)
    }
    const upper: Point[] = []
    for (const p of sorted.toReversed()) {
        while (upper.length >= 2 && cross(upper.at(-2)!, upper.at(-1)!, p) <= 0) upper.pop()
        upper.push(p)
    }
    return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}

// A stone bridge: flat feet on its two tiles and an arch over the water between, built as quads
// sorted far to near, each lit by the way it faces.
export type BridgeFace = { d: string; shade: number; joint?: string }

// Half the bridge's width, its feet's thickness, and where its arch begins on each tile, as a
// share of a square.
const HALF_WIDTH = 0.16
const FOOT = 0.1
const CROWN = 0.11
const OVERHANG = 0.16
const SPRING = 0.44
const SEGMENTS = 18

export type Vec = { x: number; y: number; z: number }

const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const crossV = (a: Vec, b: Vec): Vec => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
})
const dotV = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z
const unit = (a: Vec): Vec => {
    const length = Math.hypot(a.x, a.y, a.z)
    return { x: a.x / length, y: a.y / length, z: a.z / length }
}

// Light from the upper left and a little beyond the board, as the viewer sees it, whichever way
// the board is turned.
export function lightOf(view: BoardView): Vec {
    const plan = view.planVector(-0.45, -0.35)
    return unit({ x: plan.x, y: plan.y, z: 0.82 })
}

type BridgeFrame = {
    a: { x: number; y: number }
    d: { x: number; y: number }
    p: { x: number; y: number }
    length: number
    start: number
    end: number
    stations: number[]
    heights: (s: number) => { top: number; bottom: number }
    world: (s: number, side: number, height: number) => Vec
}

function bridgeFrame(from: Square, to: Square): BridgeFrame {
    const a = { x: from.column + 0.5, y: from.row + 0.5 }
    const b = { x: to.column + 0.5, y: to.row + 0.5 }
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const d = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
    const p = { x: -d.y, y: d.x }
    const rise = 0.22 * length + 0.1
    const start = SPRING
    const end = length - SPRING
    // Heights of the deck and the underside at distance `s` along the bridge from `a`.
    const heights = (s: number) => {
        if (s <= start || s >= end) return { top: TILE_HEIGHT + FOOT, bottom: TILE_HEIGHT }
        const arch = Math.sin((Math.PI * (s - start)) / (end - start))
        return {
            top: TILE_HEIGHT + FOOT + rise * arch,
            bottom: TILE_HEIGHT + (rise + FOOT - CROWN) * arch
        }
    }
    const stations = [-OVERHANG, start - 0.12, start]
    for (let i = 1; i < SEGMENTS; i += 1) stations.push(start + ((end - start) * i) / SEGMENTS)
    stations.push(end, end + 0.12, length + OVERHANG)

    const world = (s: number, side: number, height: number): Vec => ({
        x: a.x + d.x * s + p.x * HALF_WIDTH * side,
        y: a.y + d.y * s + p.y * HALF_WIDTH * side,
        z: height
    })
    return { a, d, p, length, start, end, stations, heights, world }
}

// The shadow a bridge casts on the water, which shows how high it arches.
export function bridgeShadow(view: BoardView, from: Square, to: Square): string {
    const { stations, heights, world } = bridgeFrame(from, to)
    const light = lightOf(view)
    const cast = (v: Vec): Point =>
        view.at(v.x - (light.x / light.z) * v.z, v.y - (light.y / light.z) * v.z, 0)
    const left = stations.map((s) => cast(world(s, 1, heights(s).top)))
    const right = stations.map((s) => cast(world(s, -1, heights(s).top)))
    return pathOf([...left, ...right.toReversed()])
}

export function bridgeFaces(view: BoardView, from: Square, to: Square): BridgeFace[] {
    const { d, p, start, end, stations, heights, world } = bridgeFrame(from, to)
    const sun = lightOf(view)
    const screen = (v: Vec): Point => view.at(v.x, v.y, v.z)
    // The direction towards the viewer, in the board's plan and height.
    const origin = view.at(0, 0)
    const towardX = (view.at(1, 0).y - origin.y) / (view.tilt * CELL)
    const towardY = (view.at(0, 1).y - origin.y) / (view.tilt * CELL)
    const eye = unit({ x: towardX * view.rise, y: towardY * view.rise, z: view.tilt })
    const depth = (v: Vec) => dotV(v, eye)

    const faces: (BridgeFace & { depth: number })[] = []
    const add = (corners: Vec[], outward: Vec, joint?: [Vec, Vec]) => {
        const normal = unit(outward)
        if (dotV(normal, eye) <= 1e-6) return
        const light = Math.max(0, dotV(normal, sun))
        faces.push({
            d: pathOf(corners.map(screen)),
            shade: 0.5 + 0.5 * light,
            joint: joint ? `M${pathOf(joint.map(screen)).slice(1, -2)}` : undefined,
            depth: corners.reduce((sum, v) => sum + depth(v), 0) / corners.length
        })
    }

    stations.slice(0, -1).forEach((s0, index) => {
        const s1 = stations[index + 1]
        const h0 = heights(s0)
        const h1 = heights(s1)
        const tl0 = world(s0, 1, h0.top)
        const tl1 = world(s1, 1, h1.top)
        const tr0 = world(s0, -1, h0.top)
        const tr1 = world(s1, -1, h1.top)
        const bl0 = world(s0, 1, h0.bottom)
        const bl1 = world(s1, 1, h1.bottom)
        const br0 = world(s0, -1, h0.bottom)
        const br1 = world(s1, -1, h1.bottom)
        let up = crossV(sub(tl1, tl0), sub(tr0, tl0))
        if (up.z < 0) up = { x: -up.x, y: -up.y, z: -up.z }
        let down = crossV(sub(bl1, bl0), sub(br0, bl0))
        if (down.z > 0) down = { x: -down.x, y: -down.y, z: -down.z }
        const arch = s0 >= start && s1 <= end
        // Every other stone of the arch shows a joint on its sides.
        const joint = arch && index % 2 === 0
        add([bl0, bl1, br1, br0], down)
        add([tl0, tl1, bl1, bl0], { x: p.x, y: p.y, z: 0 }, joint ? [bl0, tl0] : undefined)
        add([tr0, tr1, br1, br0], { x: -p.x, y: -p.y, z: 0 }, joint ? [br0, tr0] : undefined)
        add([tl0, tl1, tr1, tr0], up)
    })
    const first = stations[0]
    const last = stations.at(-1)!
    const capAt = (s: number, outward: Vec) => {
        const h = heights(s)
        add(
            [
                world(s, 1, h.bottom),
                world(s, 1, h.top),
                world(s, -1, h.top),
                world(s, -1, h.bottom)
            ],
            outward
        )
    }
    capAt(first, { x: -d.x, y: -d.y, z: 0 })
    capAt(last, { x: d.x, y: d.y, z: 0 })

    return faces
        .sort((f, g) => f.depth - g.depth)
        .map(({ d, shade, joint }) => ({ d, shade, joint }))
}
