import type { Point } from '@tabletop/common'

// Outlines on a board's plane, seen tilted: a screen point's depth is `tilt` of its distance on the
// plane, so each outline is laid out on the plane at its true width and projected back.

const ARC_STEP = Math.PI / 12

// The band `half` wide each side of the path through `points`, with round ends and round outer
// corners. One point gives a round spot.
export function planeStrip(points: readonly Point[], half: number, tilt: number): string {
    const path = distinct(points.map((point) => onPlane(point, tilt)))
    const [first] = path
    if (path.length === 1) return outlineOf(arc(first, half, 0, -2 * Math.PI), tilt)
    const back = path.toReversed()
    return outlineOf(
        [...side(path, half), ...endCap(path, half), ...side(back, half), ...endCap(back, half)],
        tilt
    )
}

function onPlane(point: Point, tilt: number): Point {
    return { x: point.x, y: point.y / tilt }
}

function outlineOf(points: readonly Point[], tilt: number): string {
    const [first, ...rest] = points.map((point) => `${round(point.x)},${round(point.y * tilt)}`)
    return `M${first}${rest.map((point) => `L${point}`).join('')}Z`
}

function round(value: number): number {
    return Math.round(value * 100) / 100
}

function distinct(points: readonly Point[]): Point[] {
    return points.filter(
        (point, index) =>
            index === 0 ||
            Math.hypot(point.x - points[index - 1].x, point.y - points[index - 1].y) > 1e-6
    )
}

// The path's left side, from its start to its end, round where it bends away and mitred where it
// bends in.
function side(path: readonly Point[], half: number): Point[] {
    const normals = path.slice(1).map((point, index) => leftNormal(path[index], point))
    const along = (point: Point, normal: Point) => ({
        x: point.x + normal.x * half,
        y: point.y + normal.y * half
    })
    const bends = path.slice(1, -1).flatMap((corner, index) => {
        const into = normals[index]
        const out = normals[index + 1]
        const cross = into.x * out.y - into.y * out.x
        const dot = into.x * out.x + into.y * out.y
        if (cross > 1e-9 || (cross > -1e-9 && dot > 0)) {
            const scale = 1 / (1 + dot)
            return [along(corner, { x: (into.x + out.x) * scale, y: (into.y + out.y) * scale })]
        }
        const from = angleOf(into)
        return arc(corner, half, from, turnBetween(from, angleOf(out)))
    })
    return [
        along(path[0], normals[0]),
        ...bends,
        along(path[path.length - 1], normals[normals.length - 1])
    ]
}

// Round the path's end, from its left side to its right.
function endCap(path: readonly Point[], half: number): Point[] {
    const end = path[path.length - 1]
    return arc(end, half, angleOf(leftNormal(path[path.length - 2], end)), -Math.PI).slice(1, -1)
}

function leftNormal(from: Point, to: Point): Point {
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    return { x: -(to.y - from.y) / length, y: (to.x - from.x) / length }
}

function angleOf(direction: Point): number {
    return Math.atan2(direction.y, direction.x)
}

// The signed turn from one angle to another, the short way round.
function turnBetween(from: number, to: number): number {
    const turn = (to - from) % (2 * Math.PI)
    if (turn > Math.PI) return turn - 2 * Math.PI
    if (turn <= -Math.PI) return turn + 2 * Math.PI
    return turn
}

function arc(center: Point, radius: number, from: number, sweep: number): Point[] {
    const steps = Math.max(1, Math.ceil(Math.abs(sweep) / ARC_STEP))
    return Array.from({ length: steps + 1 }, (_, index) => {
        const angle = from + (sweep * index) / steps
        return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) }
    })
}
