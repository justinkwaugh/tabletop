import type { AxialCoordinates, Point } from '@tabletop/common'
import { DISC_RADIUS, PEBBLE_RADIUS, type BoardView } from './geometry.js'

// A piece's footprint on the board, pushed out by `gap`, for the ring drawn round it there.
// Plan coordinates run x to the right and y away from the viewer; a pebble points along +y
// before it is turned (as scripts/looks/pieceLight.mjs shapes it).

function smoothMin(a: number, b: number, k: number): number {
    const h = Math.max(k - Math.abs(a - b), 0) / k
    return Math.min(a, b) - h * h * k * 0.25
}

function pebbleDistance(x: number, y: number): number {
    const r = PEBBLE_RADIUS
    const back = Math.hypot(x, y + r * 0.18) - r * 0.86
    const front = Math.hypot(x, y - r * 0.46) - r * 0.4
    return smoothMin(back, front, r * 0.9)
}

const STEPS = 72

// The outline where the plan's distance is `gap`, found along rays from the base centre (both
// pebble is seen whole from it).
function planOutline(gap: number): Point[] {
    return Array.from({ length: STEPS }, (_, step) => {
        const angle = (step / STEPS) * Math.PI * 2
        const dx = Math.sin(angle)
        const dy = Math.cos(angle)
        let inside = 0
        let outside = DISC_RADIUS * 2
        for (let i = 0; i < 24; i++) {
            const mid = (inside + outside) / 2
            if (pebbleDistance(dx * mid, dy * mid) < gap) inside = mid
            else outside = mid
        }
        return { x: dx * inside, y: dy * inside }
    })
}

// The ring's outline round a piece's base centre, turned `heading` sixths of a turn clockwise
// on screen and seen at `tilt`.
export function ringPoints(gap: number, heading: number, tilt: number): Point[] {
    const angle = (heading * Math.PI) / 3
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    return planOutline(gap).map(({ x, y }) => ({
        x: x * c + y * s,
        y: -(-x * s + y * c) * tilt
    }))
}

export function closedPath(points: readonly Point[]): string {
    return (
        points
            .map(
                (point, index) =>
                    `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`
            )
            .join(' ') + ' Z'
    )
}

// The smallest convex loop round all the points (Andrew's monotone chain): round a held line,
// one loop enclosing every piece's ring.
export function convexHull(points: readonly Point[]): Point[] {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
    const cross = (o: Point, a: Point, b: Point) =>
        (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
    const half = (list: Point[]) => {
        const hull: Point[] = []
        for (const point of list) {
            while (
                hull.length >= 2 &&
                cross(hull[hull.length - 2], hull[hull.length - 1], point) <= 0
            )
                hull.pop()
            hull.push(point)
        }
        hull.pop()
        return hull
    }
    return [...half(sorted), ...half(sorted.toReversed())]
}

// One loop round every piece's ring, `gap` out from its foot, as `view` sees them.
export function loopAround(
    pieces: readonly { coords: AxialCoordinates; heading: number }[],
    view: BoardView,
    gap: number
): string {
    const points = pieces.flatMap((piece) => {
        const center = view.center(piece.coords)
        return ringPoints(gap, view.facing(piece.heading), view.tilt).map((point) => ({
            x: point.x + center.x,
            y: point.y + center.y
        }))
    })
    return closedPath(convexHull(points))
}
