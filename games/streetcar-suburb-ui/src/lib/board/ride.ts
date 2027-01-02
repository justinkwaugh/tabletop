import { TOWN, type CornerId, type EdgeId } from '@tabletop/streetcar-suburb'
import type { Point } from '@tabletop/common'
import { headingOf } from './looks.js'
import { STREETCAR } from './townSizes.js'

// How a streetcar or a cyclist rides a new stretch of line as it is laid: in from the player's
// stretch behind it, if there is one, round the corner and along the new one, which is laid as far
// as the rider's front reaches. Places are in plan, distances in space widths.
export type Ride = {
    length: number
    // The stretches ridden: the one behind, and the new one.
    legs: readonly EdgeId[]
    at(distance: number): { at: Point; heading: number; leg: number }
    // How much of the new stretch is laid, 0 to 1.
    laid(distance: number): number
}

const { halfLength } = STREETCAR
// It comes in over this much of the stretch behind, and rounds a corner over this much either side.
const RUN_IN = 0.36
const BEND = 0.15
const LANE_CATCH_UP = 2.5

const cornerAt = (corner: CornerId) => TOWN.corners[corner].at
const between = (a: Point, b: Point, share: number): Point => ({
    x: a.x + (b.x - a.x) * share,
    y: a.y + (b.y - a.y) * share
})

export function otherEnd(edge: EdgeId, corner: CornerId): CornerId {
    const [a, b] = TOWN.edgeCorners(edge)
    return corner === a ? b : a
}

// The rider stops with its front at the stretch's end.
export function rideAlong(edge: EdgeId, from: CornerId, behind: EdgeId | undefined): Ride {
    const start = cornerAt(from)
    const end = cornerAt(otherEnd(edge, from))
    const stretch = Math.hypot(end.x - start.x, end.y - start.y)
    const corner = behind === undefined ? halfLength * -0.2 : RUN_IN
    const back = behind === undefined ? undefined : cornerAt(otherEnd(behind, from))
    const length = corner + stretch - halfLength
    const line = (distance: number): Point => {
        const along = distance - corner
        if (along >= 0 || back === undefined) return between(start, end, along / stretch)
        return between(start, back, -along / stretch)
    }
    const place = (distance: number): Point => {
        const along = distance - corner
        if (back === undefined || Math.abs(along) >= BEND) return line(distance)
        // Through the corner on a curve that leaves the street's middle BEND before it.
        const t = (along / BEND + 1) / 2
        const a = line(corner - BEND)
        const b = line(corner + BEND)
        return between(between(a, start, t), between(start, b, t), t)
    }
    return {
        length,
        legs: behind === undefined ? [edge] : [behind, edge],
        at(distance) {
            const ahead = place(distance + 0.005)
            const before = place(distance - 0.005)
            return {
                at: place(distance),
                heading: headingOf(Math.atan2(ahead.y - before.y, ahead.x - before.x)),
                leg: behind === undefined || distance < corner ? 0 : 1
            }
        },
        // At first it grows out to the rider, who comes into view over the corner itself.
        laid: (distance) => {
            const front = Math.min(distance + halfLength - corner, distance * LANE_CATCH_UP)
            return Math.min(1, Math.max(0, front / stretch))
        }
    }
}

// The headings the rider turns through, in order.
export function headingsOf(ride: Ride): number[] {
    const steps = 60
    const all = Array.from(
        { length: steps + 1 },
        (_, k) => ride.at((ride.length * k) / steps).heading
    )
    return [...new Set(all)]
}
