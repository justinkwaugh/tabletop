import type { Point } from '@tabletop/common'
import { HexKind, MAP_HEXES, type HexId } from '@tabletop/wabash-cannonball'
import { HEX_RADIUS, hexCenter, hexCorners } from './boardGeometry.js'

// The sea's hatch and the industrial cities' hatch are each one path of lines running down to the
// right, cut to the shape they cover: no pattern fill, so they cost what any path costs to paint.
// `spacing` is how far apart the lines start along the shape's top edge.
export const SEA_HATCH = { spacing: 7, width: 1.5 }
export const INDUSTRIAL_HATCH = { spacing: 6, width: 2, inset: 1 }

function pointText(point: Point): string {
    return `${point.x.toFixed(1)} ${point.y.toFixed(1)}`
}

// Where the line x - y = `offset` crosses a convex shape: the two points it enters and leaves by,
// or none where it only touches a corner or misses.
function crossing(corners: readonly Point[], offset: number): [Point, Point] | undefined {
    const points: Point[] = []
    corners.forEach((from, index) => {
        const to = corners[(index + 1) % corners.length]
        if (!to) return
        const a = from.x - from.y - offset
        const b = to.x - to.y - offset
        if (a === b || a * b > 0 || (b === 0 && a !== 0)) return
        const t = a / (a - b)
        points.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t })
    })
    const sorted = points.toSorted((p, q) => p.x - q.x)
    const first = sorted[0]
    const last = sorted.at(-1)
    if (!first || !last || Math.hypot(first.x - last.x, first.y - last.y) < 0.5) return undefined
    return [first, last]
}

export function hatchPath(corners: readonly Point[], spacing: number): string {
    const offsets = corners.map((corner) => corner.x - corner.y)
    const first = Math.ceil(Math.min(...offsets) / spacing)
    const last = Math.floor(Math.max(...offsets) / spacing)
    const segments: string[] = []
    for (let line = first; line <= last; line++) {
        const ends = crossing(corners, line * spacing)
        if (ends) segments.push(`M${pointText(ends[0])}L${pointText(ends[1])}`)
    }
    return segments.join('')
}

export function seaHatchPath(width: number, height: number): string {
    const corners = [
        { x: 0, y: 0 },
        { x: width, y: 0 },
        { x: width, y: height },
        { x: 0, y: height }
    ]
    return hatchPath(corners, SEA_HATCH.spacing)
}

// Every industrial city's hatch, just inside its edge, as one path.
export function industrialHatchPath(): string {
    return MAP_HEXES.filter((hex) => hex.kind === HexKind.IndustrialCity)
        .map((hex) =>
            hatchPath(
                hexCorners(hexCenter(hex), HEX_RADIUS - INDUSTRIAL_HATCH.inset),
                INDUSTRIAL_HATCH.spacing
            )
        )
        .join('')
}

// The dim layer while the map offers picks: every land hex that is not a pick, as one path of
// closed hexes, so one translucent fill covers them all. The sea is never in it.
export function dimPath(picks: readonly HexId[]): string {
    const picked = new Set(picks)
    return MAP_HEXES.filter((hex) => !picked.has(hex.id))
        .map((hex) => `M${hexCorners(hexCenter(hex)).map(pointText).join('L')}Z`)
        .join('')
}
