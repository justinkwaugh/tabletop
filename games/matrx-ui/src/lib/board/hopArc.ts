import type { Point } from '@tabletop/common'

export type HopArc = { path: string; head: string }

// A hop through the air from one point to another on screen: it rises straight up off the board
// and comes down, topping out `lift` above the line between them halfway, so seen from any side it
// bows upward. Its ends stop `inset` short of the points, and the arrowhead `size` long finishes it
// along the way it comes in.
export function hopArc(from: Point, to: Point, lift: number, size: number, inset = 0): HopArc {
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    const chord = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
    const start = { x: from.x + chord.x * inset, y: from.y + chord.y * inset }
    const end = { x: to.x - chord.x * inset, y: to.y - chord.y * inset }
    const control = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 - lift * 2 }
    const inward = Math.hypot(end.x - control.x, end.y - control.y)
    const along = { x: (end.x - control.x) / inward, y: (end.y - control.y) / inward }
    const back = { x: end.x - along.x * size, y: end.y - along.y * size }
    const side = { x: -along.y * size * 0.55, y: along.x * size * 0.55 }
    return {
        path: `M${pair(start)}Q${pair(control)} ${pair(back)}`,
        head: `M${pair(end)}L${pair({ x: back.x + side.x, y: back.y + side.y })}L${pair({ x: back.x - side.x, y: back.y - side.y })}Z`
    }
}

function pair(point: Point): string {
    return `${Math.round(point.x * 100) / 100},${Math.round(point.y * 100) / 100}`
}
