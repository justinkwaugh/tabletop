import type { Point } from '@tabletop/common'

// How far along the segment, from its tail, the arrow's tip sits, and the arrow's size.
const ARROW_AT = 0.38
const ARROW_LENGTH = 11
const ARROW_HALF_WIDTH = 5.5

// The arrow on a one-way segment, as its tip and the two ends of its base: it points from the
// end the segment is built from towards the other end.
export function oneWayArrow(tail: Point, head: Point): [Point, Point, Point] {
    const dx = head.x - tail.x
    const dy = head.y - tail.y
    const length = Math.hypot(dx, dy)
    const ux = dx / length
    const uy = dy / length
    const tip = { x: tail.x + dx * ARROW_AT, y: tail.y + dy * ARROW_AT }
    const base = { x: tip.x - ux * ARROW_LENGTH, y: tip.y - uy * ARROW_LENGTH }
    return [
        tip,
        { x: base.x - uy * ARROW_HALF_WIDTH, y: base.y + ux * ARROW_HALF_WIDTH },
        { x: base.x + uy * ARROW_HALF_WIDTH, y: base.y - ux * ARROW_HALF_WIDTH }
    ]
}

export function pointList(points: readonly Point[]): string {
    return points.map((point) => `${point.x},${point.y}`).join(' ')
}
