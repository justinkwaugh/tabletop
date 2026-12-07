import type { Point } from '@tabletop/common'
import { PYRAMID_BASE, slantHeight } from './pyramid.js'
import { hull } from './hull.js'
import type { PyramidSize } from '@tabletop/homeworlds'

// Marks on the table follow the pieces' footprints: a lying ship's triangular face, a standing
// star's square base, each grown by a margin with rounded corners, in table units, to be seen
// through the board's view like the table itself.

function turned(x: number, y: number, angle: number): Point {
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    return { x: x * cos - y * sin, y: x * sin + y * cos }
}

// The face a ship lies on: its base edge at the back, its tip ahead along its heading.
export function shipFootprint(at: Point, size: PyramidSize, heading: number): Point[] {
    const half = PYRAMID_BASE[size] / 2
    const reach = slantHeight(size) / 2
    return [
        [-half, -reach],
        [half, -reach],
        [0, reach]
    ].map(([x, y]) => {
        const point = turned(x, y, -heading)
        return { x: at.x + point.x, y: at.y + point.y }
    })
}

// A standing star's square base, turned as it stands.
export function starFootprint(at: Point, size: PyramidSize, yaw: number): Point[] {
    const half = PYRAMID_BASE[size] / 2
    return [
        [-half, -half],
        [half, -half],
        [half, half],
        [-half, half]
    ].map(([x, y]) => {
        const point = turned(x, y, yaw)
        return { x: at.x + point.x, y: at.y + point.y }
    })
}

// Every point `margin` from the convex hull of `points`: straight along its edges, round at its
// corners.
export function roundedOutline(points: readonly Point[], margin: number, steps = 8): Point[] {
    const corners = hull(points)
    const centre = {
        x: corners.reduce((sum, point) => sum + point.x, 0) / corners.length,
        y: corners.reduce((sum, point) => sum + point.y, 0) / corners.length
    }
    // The outward normal of the edge from `a` to `b`, as an angle.
    const outward = (a: Point, b: Point) => {
        let normal = { x: b.y - a.y, y: a.x - b.x }
        const middle = { x: (a.x + b.x) / 2 - centre.x, y: (a.y + b.y) / 2 - centre.y }
        if (normal.x * middle.x + normal.y * middle.y < 0) normal = { x: -normal.x, y: -normal.y }
        return Math.atan2(normal.y, normal.x)
    }
    return corners.flatMap((corner, index) => {
        const before = corners[(index + corners.length - 1) % corners.length]
        const after = corners[(index + 1) % corners.length]
        const from = outward(before, corner)
        let sweep = outward(corner, after) - from
        while (sweep > Math.PI) sweep -= Math.PI * 2
        while (sweep <= -Math.PI) sweep += Math.PI * 2
        return Array.from({ length: steps + 1 }, (_, step) => {
            const angle = from + (sweep * step) / steps
            return {
                x: corner.x + Math.cos(angle) * margin,
                y: corner.y + Math.sin(angle) * margin
            }
        })
    })
}
