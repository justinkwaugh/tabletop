import type { Square } from '@tabletop/ponte-del-diavolo'
import { BoardView, pathOf, TILE_HEIGHT, type Point } from './view.js'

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

export type Vec = { x: number; y: number; z: number }

// Light from the upper left and a little beyond the board, as the viewer sees it, whichever way
// the board is turned.
export function lightOf(view: BoardView): Vec {
    const plan = view.planVector(-0.45, -0.35)
    const length = Math.hypot(plan.x, plan.y, 0.82)
    return { x: plan.x / length, y: plan.y / length, z: 0.82 / length }
}
