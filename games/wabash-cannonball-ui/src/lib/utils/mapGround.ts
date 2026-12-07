import type { Point } from '@tabletop/common'
import { MAP_HEXES, type HexId } from '@tabletop/wabash-cannonball'
import { hexCenter, hexCorners } from './boardGeometry.js'

function pointText(point: Point): string {
    return `${point.x.toFixed(1)} ${point.y.toFixed(1)}`
}

// The dim layer while the map offers picks: every land hex that is not a pick, as one path of
// closed hexes, so one translucent fill covers them all. The ground is never in it.
export function dimPath(picks: readonly HexId[]): string {
    const picked = new Set(picks)
    return MAP_HEXES.filter((hex) => !picked.has(hex.id))
        .map((hex) => `M${hexCorners(hexCenter(hex)).map(pointText).join('L')}Z`)
        .join('')
}

// The map's outline: every hex edge no other hex shares, as one path of segments, so the edge of
// the playing area can be ruled round its outer hexes. Ends are matched to a tenth of a unit.
export function mapOutlinePath(): string {
    const edges = new Map<string, [Point, Point]>()
    const counts = new Map<string, number>()
    for (const hex of MAP_HEXES) {
        const corners = hexCorners(hexCenter(hex))
        corners.forEach((from, index) => {
            const to = corners[(index + 1) % corners.length]
            if (!to) return
            const ends = [pointText(from), pointText(to)].sort()
            const key = ends.join('|')
            counts.set(key, (counts.get(key) ?? 0) + 1)
            edges.set(key, [from, to])
        })
    }
    const segments: string[] = []
    for (const [key, [from, to]] of edges) {
        if (counts.get(key) === 1) segments.push(`M${pointText(from)}L${pointText(to)}`)
    }
    return segments.join('')
}
