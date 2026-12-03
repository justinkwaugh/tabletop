import type { OffsetCoordinates, Point } from '@tabletop/common'
import { CELL, type BoardView } from './geometry.js'

// One side of a road's outline, on screen: from the middle of the starting space's outer edge,
// along the road, to the middle of the last space's outer edge.
export type RoadSide = { d: string; length: number }

// A road drawn as one shape: its outline in two sides, and its middle line on the board's plane,
// which stroked `width` wide with square ends and corners fills the outline.
export type RoadShape = { sides: [RoadSide, RoadSide]; middle: RoadSide; width: number }

// The outline round a road's spaces as one shape, `inset` inside the cells, split into its two
// sides so it can grow from the edge the road starts on to the edge it ends on.
export function roadOutline(
    view: BoardView,
    road: readonly OffsetCoordinates[],
    inset: number
): RoadShape {
    const centers = road.map((coords) => view.plan(coords))
    const half = CELL / 2 - inset
    // The way the road runs into and out of each space; an end space runs on as its neighbour.
    const ways = centers.slice(1).map((center, index) => unit(minus(center, centers[index])))
    const into = (index: number) => ways[index - 1] ?? ways[0] ?? { x: 1, y: 0 }
    const outOf = (index: number) => ways[index] ?? into(index)
    const last = centers.length - 1
    const start = plus(centers[0], scale(into(0), -half))
    const end = plus(centers[last], scale(outOf(last), half))

    const side = (hand: 1 | -1): RoadSide => {
        const across = (way: Point) => scale({ x: -way.y, y: way.x }, hand * half)
        const points = [start, plus(start, across(into(0)))]
        for (let index = 1; index < last; index++) {
            const a = into(index)
            const b = outOf(index)
            if (a.x === b.x && a.y === b.y) continue
            points.push(plus(centers[index], plus(across(a), across(b))))
        }
        points.push(plus(end, across(outOf(last))), end)
        const shown = points.map((point) => view.project(point))
        let length = 0
        for (let index = 1; index < shown.length; index++) {
            length += Math.hypot(
                shown[index].x - shown[index - 1].x,
                shown[index].y - shown[index - 1].y
            )
        }
        const d = `M ${shown.map((point) => `${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' L ')}`
        return { d, length }
    }
    let length = 0
    for (let index = 1; index < centers.length; index++) {
        length += Math.hypot(
            centers[index].x - centers[index - 1].x,
            centers[index].y - centers[index - 1].y
        )
    }
    const middle = {
        d: `M ${centers.map((point) => `${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' L ')}`,
        length
    }
    return { sides: [side(1), side(-1)], middle, width: half * 2 }
}

function plus(a: Point, b: Point): Point {
    return { x: a.x + b.x, y: a.y + b.y }
}

function minus(a: Point, b: Point): Point {
    return { x: a.x - b.x, y: a.y - b.y }
}

function scale(a: Point, by: number): Point {
    return { x: a.x * by, y: a.y * by }
}

function unit(a: Point): Point {
    const length = Math.hypot(a.x, a.y)
    return length === 0 ? { x: 0, y: 0 } : { x: a.x / length, y: a.y / length }
}
