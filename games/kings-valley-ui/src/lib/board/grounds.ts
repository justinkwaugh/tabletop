import type { Point } from '@tabletop/common'
import {
    CellShape,
    geometryOf,
    type BoardStyle,
    type Geometry,
    type Layout
} from '@tabletop/kings-valley'

// On the hex board the valley and its three forks lie under water this far below the meadows.
export const TRIDENT_FORD_LEVEL = -0.05

// So that each stream runs into the river a full cell wide.
export function tridentFords(geometry: Geometry): number[] {
    if (geometry.shape === CellShape.Square) {
        const mid = (geometry.size - 1) / 2
        return geometry.cells
            .map((_, cell) => cell)
            .filter((cell) => {
                const dc = Math.abs(geometry.columnOf(cell) - mid)
                const dr = Math.abs(geometry.rowOf(cell) - mid)
                return dc + dr === 2 || (Math.min(dc, dr) === 0 && dc + dr > 2)
            })
    }
    const ways = [0, 120, 240].map((degrees) => {
        const r = (degrees * Math.PI) / 180
        return { x: Math.cos(r), y: Math.sin(r) }
    })
    return geometry.cells
        .map((_, cell) => cell)
        .filter((cell) => {
            const c = geometry.cells[cell]
            return ways.some(
                (w) => c.x * w.x + c.y * w.y > 0.5 && Math.abs(c.x * w.y - c.y * w.x) < 0.1
            )
        })
}

// Either side of a stream's line, in cells.
export const TRIDENT_STREAM = 0.2

export function tridentWays(geometry: Geometry): { ways: Point[]; edge: number } {
    const square = geometry.shape === CellShape.Square
    return {
        ways: (square ? [0, 90, 180, 270] : [0, 120, 240]).map((degrees) => {
            const r = (degrees * Math.PI) / 180
            return { x: Math.cos(r), y: Math.sin(r) }
        }),
        edge: square ? (geometry.size - 1) / 2 : 2
    }
}

// On the square boards the streams cross the meadows' corners between fords.
export function tridentStreams(geometry: Geometry): [Point, Point][] {
    const { ways, edge } = tridentWays(geometry)
    if (geometry.shape !== CellShape.Square)
        return ways.map((w) => [
            { x: 0, y: 0 },
            { x: w.x * 3.4, y: w.y * 3.4 }
        ])
    const streams: [Point, Point][] = []
    const fords = tridentFords(geometry)
    for (const a of fords) {
        const pa = geometry.cells[a]
        for (const b of fords) {
            const pb = geometry.cells[b]
            if (b > a && Math.hypot(pa.x - pb.x, pa.y - pb.y) < 1.5) streams.push([pa, pb])
        }
        const w = ways.find((way) => pa.x * way.x + pa.y * way.y > edge - 0.5)
        const out = edge + 1.4
        if (w) streams.push([pa, { x: w.x * out, y: w.y * out }])
    }
    return streams
}

export function segmentDistance(x: number, y: number, a: Point, b: Point): number {
    const ex = b.x - a.x
    const ey = b.y - a.y
    const t = Math.min(1, Math.max(0, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey)))
    return Math.hypot(x - a.x - ex * t, y - a.y - ey * t)
}

export function cellGrounds(layout: Layout, style: BoardStyle | undefined): number[] {
    const geometry = geometryOf(layout)
    const grounds = geometry.cells.map(() => 0)
    if (style === 'trident') {
        for (const cell of [geometry.valley, ...tridentFords(geometry)]) {
            grounds[cell] = TRIDENT_FORD_LEVEL
        }
    }
    return grounds
}

export function waterOf(
    layout: Layout,
    style: BoardStyle | undefined,
    grounds: readonly number[]
): (x: number, y: number) => boolean {
    const geometry = geometryOf(layout)
    const streams = style === 'trident' ? tridentStreams(geometry) : []
    return (x, y) => {
        let nearest = 0
        let best = Infinity
        geometry.cells.forEach((c, cell) => {
            const d = Math.hypot(c.x - x, c.y - y)
            if (d < best) {
                best = d
                nearest = cell
            }
        })
        return (
            grounds[nearest] < 0 ||
            streams.some(([a, b]) => segmentDistance(x, y, a, b) < TRIDENT_STREAM)
        )
    }
}
