import type { OffsetCoordinates, Point } from '@tabletop/common'
import { CELL, type BoardView } from './geometry.js'

// One side of a road's outline on the board's plane: from the middle of the starting space's
// outer edge, along the road, to the middle of the last space's outer edge.
export type RoadSide = { d: string; length: number; points: readonly Point[] }

// A road drawn as one shape on the board's plane: its outline in two sides, and its middle line,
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
        return line(points)
    }
    return { sides: [side(1), side(-1)], middle: line(centers), width: half * 2 }
}

function line(points: readonly Point[]): RoadSide {
    let length = 0
    for (let index = 1; index < points.length; index++) {
        length += Math.hypot(
            points[index].x - points[index - 1].x,
            points[index].y - points[index - 1].y
        )
    }
    const d = `M ${points.map((point) => `${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' L ')}`
    return { d, length, points }
}

// A line on the board's plane drawn `width` wide with square ends and mitred corners, as far along
// it as `t` of its length, as a filled outline on screen: in perspective a stroke would not narrow
// with the distance, so the strip is laid out on the plane and each corner of it projected.
export function stripOf(
    line: RoadSide,
    t: number,
    width: number,
    project: (point: Point) => Point
): string {
    const reached = t * line.length
    if (reached <= 0) return ''
    // The line up to where it has reached.
    const points = [line.points[0]]
    let gone = 0
    for (let index = 1; index < line.points.length && gone < reached; index++) {
        const from = line.points[index - 1]
        const to = line.points[index]
        const length = Math.hypot(to.x - from.x, to.y - from.y)
        const left = reached - gone
        points.push(left >= length ? to : plus(from, scale(unit(minus(to, from)), left)))
        gone += length
    }
    const half = width / 2
    const ways = points.slice(1).map((point, index) => unit(minus(point, points[index])))
    if (ways.length === 0) return ''
    const across = (way: Point) => ({ x: -way.y, y: way.x })
    const last = points.length - 1
    // Each point's offset to one side: square past the ends, mitred at the corners.
    const offsets = points.map((point, index) => {
        if (index === 0) return plus(point, scale(ways[0], -half))
        if (index === last) return plus(point, scale(ways[last - 1], half))
        return point
    })
    const side = (hand: 1 | -1) =>
        offsets.map((point, index) => {
            const a = ways[Math.max(0, index - 1)]
            const b = ways[Math.min(ways.length - 1, index)]
            const miter = plus(across(a), across(b))
            const along = 1 + a.x * b.x + a.y * b.y
            return plus(point, scale(miter, (hand * half) / Math.max(along, 0.01)))
        })
    const outline = [...side(1), ...side(-1).reverse()].map(project)
    return `M ${outline.map((point) => `${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' L ')} Z`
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
