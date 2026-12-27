import { TILE_RADIUS, hexCoords, type HexId, type PlacedTile } from '@tabletop/antiquity'
import { insetLoop, loopsPath, traceLoops, type Edge, type Point } from '$lib/geometry/loops.js'

export type { Point }

// The side of a hex in drawing units, and its height from flat edge to flat edge.
export const SIDE = 40
export const HEX_HEIGHT = Math.sqrt(3) * SIDE

const CORNERS: readonly Point[] = [0, 1, 2, 3, 4, 5].map((corner) => ({
    x: SIDE * Math.cos((corner * Math.PI) / 3),
    y: SIDE * Math.sin((corner * Math.PI) / 3)
}))

// The hex across each edge, from the lower right one round.
const ACROSS: readonly { q: number; r: number }[] = [
    { q: 1, r: 0 },
    { q: 0, r: 1 },
    { q: -1, r: 1 },
    { q: -1, r: 0 },
    { q: 0, r: -1 },
    { q: 1, r: -1 }
]

function centerAt(q: number, r: number): Point {
    return { x: 1.5 * SIDE * q, y: HEX_HEIGHT * (r + q / 2) }
}

export function hexCenter(id: HexId): Point {
    const { q, r } = hexCoords(id)
    return centerAt(q, r)
}

export function hexPath(id: HexId, inset = 0): string {
    const { x, y } = hexCenter(id)
    const scale = 1 - inset / (HEX_HEIGHT / 2)
    return loopsPath([
        CORNERS.map((corner) => ({ x: x + corner.x * scale, y: y + corner.y * scale }))
    ])
}

export function hexesPath(ids: Iterable<HexId>, inset = 0): string {
    return [...ids].map((id) => hexPath(id, inset)).join('')
}

export function landOutline(ids: Iterable<HexId>, inset = 0): string {
    const land = new Set(ids)
    const edges = [...land].flatMap((id) => {
        const { q, r } = hexCoords(id)
        const { x, y } = centerAt(q, r)
        const corner = (index: number) => {
            const { x: dx, y: dy } = CORNERS[index % 6]
            return { x: x + dx, y: y + dy }
        }
        return ACROSS.flatMap((next, index): Edge[] =>
            land.has(`${q + next.q},${r + next.r}`)
                ? []
                : [{ from: corner(index), to: corner(index + 1) }]
        )
    })
    const loops = traceLoops(edges)
    return loopsPath(inset === 0 ? loops : loops.map((loop) => insetLoop(loop, inset)))
}

function borderOf(ids: Iterable<HexId>): Set<string> {
    const land = new Set(ids)
    const sides = [...land].flatMap((id) => {
        const { q, r } = hexCoords(id)
        return ACROSS.map((next) => `${q + next.q},${r + next.r}`)
            .filter((next) => !land.has(next))
            .map((next) => (id < next ? `${id} ${next}` : `${next} ${id}`))
    })
    return new Set(sides)
}

// On the border itself, unless a land before it already has a line along part of the same border.
export function borderLanes(lands: readonly Iterable<HexId>[]): number[] {
    const borders = lands.map(borderOf)
    const lanes: number[] = []
    for (const [index, border] of borders.entries()) {
        const taken = new Set(
            lanes.filter((_lane, other) => !border.isDisjointFrom(borders[other]))
        )
        lanes[index] = borders.findIndex((_other, lane) => !taken.has(lane))
    }
    return lanes
}

export type Box = { x: number; y: number; width: number; height: number }

export function boxOf(ids: Iterable<HexId>, margin = 0): Box {
    const centers = [...ids].map(hexCenter)
    const left = Math.min(...centers.map(({ x }) => x)) - SIDE - margin
    const top = Math.min(...centers.map(({ y }) => y)) - HEX_HEIGHT / 2 - margin
    const right = Math.max(...centers.map(({ x }) => x)) + SIDE + margin
    const bottom = Math.max(...centers.map(({ y }) => y)) + HEX_HEIGHT / 2 + margin
    return { x: left, y: top, width: right - left, height: bottom - top }
}

export function tileBox({ center }: PlacedTile): Box & { middle: Point } {
    const middle = centerAt(center.q, center.r)
    const width = (3 * TILE_RADIUS + 2) * SIDE
    // The scans are 2000 by 2228.
    const height = width * 1.114
    return { x: middle.x - width / 2, y: middle.y - height / 2, width, height, middle }
}
