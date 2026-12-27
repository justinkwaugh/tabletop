import {
    COLUMN_COUNT,
    HEX_IDS,
    JUNCTION_FIVE,
    LOWER_RIVER,
    MOUTH,
    RIVER_COURSES,
    RIVER_IDS,
    ROW_COUNT,
    hex,
    hexIdAt,
    RiverId,
    type HexId
} from '@tabletop/ur-1830-bc'
import type { Point } from '@tabletop/common'

export type { Point }

// Pointy-topped hexes; rows A, C, E, G and I sit half a hex east of the others.
export const HEX_RADIUS = 60
export const HEX_WIDTH = Math.sqrt(3) * HEX_RADIUS
export const ROW_STEP = 1.5 * HEX_RADIUS

// Room around the hexes for the state names printed on the board's edge.
export const MARGIN = { left: 90, right: 90, top: 90, bottom: 96 }

export function centreOf(row: number, col: number): Point {
    const shift = row % 2 === 0 ? HEX_WIDTH / 2 : 0
    return {
        x: MARGIN.left + col * HEX_WIDTH + shift + HEX_WIDTH / 2,
        y: MARGIN.top + row * ROW_STEP + HEX_RADIUS
    }
}

export function hexCentre(hexId: HexId): Point {
    const { row, col } = hex(hexId)
    return centreOf(row, col)
}

// Corner i sits at angle 60i - 90 degrees: corner 0 is the top, then clockwise.
// The map is cut flat across the top and bottom rows: pieces there sit a little in from the cut.
const RIM_NUDGE = 12
export function pieceCentre(hexId: HexId): Point {
    const centre = hexCentre(hexId)
    const { row } = hex(hexId)
    const dy = row === 0 ? RIM_NUDGE : row === ROW_COUNT - 1 ? -RIM_NUDGE : 0
    return { x: centre.x, y: centre.y + dy }
}

export function corner(centre: Point, index: number, radius = HEX_RADIUS): Point {
    const angle = (Math.PI / 180) * (60 * index - 90)
    return { x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) }
}

export function hexPoints(hexId: HexId, radius = HEX_RADIUS): string {
    const centre = hexCentre(hexId)
    return [0, 1, 2, 3, 4, 5]
        .map((index) => corner(centre, index, radius))
        .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
        .join(' ')
}

// The neighbour across each side: side i runs from corner i to corner i + 1.
function neighbourAcross(hexId: HexId, side: number): HexId | undefined {
    const { row, col } = hex(hexId)
    const even = row % 2 === 0
    const offsets: [number, number][] = [
        [-1, even ? 1 : 0],
        [0, 1],
        [1, even ? 1 : 0],
        [1, even ? 0 : -1],
        [0, -1],
        [-1, even ? 0 : -1]
    ]
    const [dr, dc] = offsets[side]
    const r = row + dr
    const c = col + dc
    if (r < 0 || r >= ROW_COUNT || c < 0 || c >= COLUMN_COUNT) return undefined
    return hexIdAt(r, c)
}

export type Edge = { from: Point; to: Point; hexId: HexId; neighbourId?: HexId }

// Every hex side once: shared sides from the hex with the lower id, and the board's rim.
export function hexEdges(): Edge[] {
    const edges: Edge[] = []
    for (const hexId of HEX_IDS) {
        const centre = hexCentre(hexId)
        for (let side = 0; side < 6; side++) {
            const neighbourId = neighbourAcross(hexId, side)
            if (neighbourId !== undefined && neighbourId < hexId) continue
            edges.push({
                from: corner(centre, side),
                to: corner(centre, (side + 1) % 6),
                hexId,
                ...(neighbourId !== undefined ? { neighbourId } : {})
            })
        }
    }
    return edges
}

// The rim of a set of areas as closed loops, one per group of touching areas: sides shared by two
// of the areas are left out. Three hexes meet at every corner, so each corner starts one side.
export function areasOutline(hexIds: readonly HexId[]): string {
    const inside = new Set(hexIds)
    const key = (point: Point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`
    const next = new Map<string, Point>()
    for (const hexId of inside) {
        const centre = hexCentre(hexId)
        for (let side = 0; side < 6; side++) {
            const neighbourId = neighbourAcross(hexId, side)
            if (neighbourId !== undefined && inside.has(neighbourId)) continue
            next.set(key(corner(centre, side)), corner(centre, (side + 1) % 6))
        }
    }
    const loops: string[] = []
    while (next.size > 0) {
        const [startKey] = next.keys()
        const points: string[] = [startKey]
        let at = startKey
        for (;;) {
            const to = next.get(at)
            next.delete(at)
            if (!to || key(to) === startKey) break
            at = key(to)
            points.push(at)
        }
        loops.push(`M${points.join(' L')} Z`)
    }
    return loops.join(' ')
}

// Where each river enters the board, and where the water leaves it.
const SOURCES: Record<RiverId, Point> = {
    one: { x: -1, y: 0 },
    two: { x: 0, y: -1 },
    three: { x: 1, y: 0 }
}

// The Bezier controls for the stretch from points[index] to points[index + 1] of a smooth
// path through the points.
function controls(points: Point[], index: number): [Point, Point] {
    const previous = points[index]
    const current = points[index + 1]
    const before = points[index - 1] ?? previous
    const after = points[index + 2] ?? current
    return [
        { x: previous.x + (current.x - before.x) / 6, y: previous.y + (current.y - before.y) / 6 },
        { x: current.x - (after.x - previous.x) / 6, y: current.y - (after.y - previous.y) / 6 }
    ]
}

function smoothPath(points: Point[]): string {
    if (points.length < 2) return ''
    let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`
    for (let index = 0; index + 1 < points.length; index++) {
        const [c1, c2] = controls(points, index)
        const current = points[index + 1]
        d += ` C${c1.x.toFixed(1)},${c1.y.toFixed(1)} ${c2.x.toFixed(1)},${c2.y.toFixed(1)} ${current.x.toFixed(1)},${current.y.toFixed(1)}`
    }
    return d
}

function offBoard(point: Point, direction: Point): Point {
    return {
        x: point.x + direction.x * HEX_RADIUS * 1.2,
        y: point.y + direction.y * HEX_RADIUS * 1.2
    }
}

// The board's river strokes: the three rivers, then the lower river and the mouth.
export type StrokeId = RiverId | 'lower' | 'mouth'
export type RiverStroke = { id: StrokeId; d: string; width: number; points: Point[] }

export function isRiverId(id: StrokeId): id is RiverId {
    return id !== 'lower' && id !== 'mouth'
}

export function riverStroke(id: StrokeId): RiverStroke {
    const stroke = riverStrokes().find((candidate) => candidate.id === id)
    if (!stroke) throw Error(`No river stroke ${id}`)
    return stroke
}

// The order the rivers flow in, printed by each one's source.
export const RIVER_NUMBER: Record<RiverId, number> = {
    [RiverId.One]: 1,
    [RiverId.Two]: 2,
    [RiverId.Three]: 3
}

// The three rivers from their sources to the confluences, then the lower river and the mouth.
export function riverStrokes(): RiverStroke[] {
    const strokes: RiverStroke[] = RIVER_IDS.map((riverId) => {
        const course = RIVER_COURSES[riverId].map(hexCentre)
        const joins = riverId === RiverId.One ? JUNCTION_FIVE : LOWER_RIVER[0]
        const points = [offBoard(course[0], SOURCES[riverId]), ...course, hexCentre(joins)]
        return { id: riverId, d: smoothPath(points), width: 20, points }
    })
    const lower = [...LOWER_RIVER, JUNCTION_FIVE].map(hexCentre)
    strokes.push({ id: 'lower', d: smoothPath(lower), width: 24, points: lower })
    const mouth = [JUNCTION_FIVE, MOUTH].map(hexCentre)
    const mouthPoints = [...mouth, offBoard(mouth[1], { x: 0, y: 1 })]
    strokes.push({ id: 'mouth', d: smoothPath(mouthPoints), width: 28, points: mouthPoints })
    return strokes
}

export type FlowArrow = { x: number; y: number; angle: number }

// The second edition (2025) board fills a rectangle: the half areas at the ragged sides are drawn out
// to the frame in the land of the nearest area, and the top and bottom rows are cut flat across
// their side corners. A cell is a grid place, on the board or not.
export type MapCell = { centre: Point; hexId?: HexId; nearest: HexId }

export const MAP_FRAME = {
    left: MARGIN.left,
    top: MARGIN.top + HEX_RADIUS * 0.5,
    right: MARGIN.left + (COLUMN_COUNT + 0.5) * HEX_WIDTH,
    bottom: MARGIN.top + (ROW_COUNT - 1) * ROW_STEP + HEX_RADIUS * 1.5
}

export function mapCells(): MapCell[] {
    const cells: MapCell[] = []
    for (let row = -1; row <= ROW_COUNT; row++) {
        for (let col = -1; col <= COLUMN_COUNT; col++) {
            const centre = centreOf(row, col)
            const onBoard = row >= 0 && row < ROW_COUNT && col >= 0 && col < COLUMN_COUNT
            if (onBoard) {
                const hexId = hexIdAt(row, col)
                cells.push({ centre, hexId, nearest: hexId })
                continue
            }
            if (
                centre.x + HEX_WIDTH / 2 <= MAP_FRAME.left ||
                centre.x - HEX_WIDTH / 2 >= MAP_FRAME.right ||
                centre.y + HEX_RADIUS <= MAP_FRAME.top ||
                centre.y - HEX_RADIUS >= MAP_FRAME.bottom
            )
                continue
            cells.push({ centre, nearest: nearestHex(centre) })
        }
    }
    return cells
}

export function nearestHex(point: Point): HexId {
    let best = HEX_IDS[0]
    let bestDistance = Infinity
    for (const hexId of HEX_IDS) {
        const centre = hexCentre(hexId)
        const distance = (centre.x - point.x) ** 2 + (centre.y - point.y) ** 2
        if (distance < bestDistance) {
            best = hexId
            bestDistance = distance
        }
    }
    return best
}

export function cellPoints(centre: Point, radius = HEX_RADIUS): string {
    return [0, 1, 2, 3, 4, 5]
        .map((index) => corner(centre, index, radius))
        .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
        .join(' ')
}

export type CellSide = { from: Point; to: Point; a: MapCell; b: MapCell }

// The sides two cells share.
export function cellSides(cells: MapCell[]): CellSide[] {
    const sides: CellSide[] = []
    for (let i = 0; i < cells.length; i++) {
        for (let j = i + 1; j < cells.length; j++) {
            const a = cells[i]
            const b = cells[j]
            const distance = Math.hypot(a.centre.x - b.centre.x, a.centre.y - b.centre.y)
            if (Math.abs(distance - HEX_WIDTH) > 1) continue
            const shared = [0, 1, 2, 3, 4, 5]
                .map((index) => corner(a.centre, index))
                .filter(
                    (point) =>
                        Math.hypot(point.x - b.centre.x, point.y - b.centre.y) < HEX_RADIUS + 1
                )
            if (shared.length === 2) sides.push({ from: shared[0], to: shared[1], a, b })
        }
    }
    return sides
}

// A point part way down a river, counted in stretches from where it starts (the first stretch
// runs in from the board's edge), turned along the flow.
export function pointAlong(stroke: RiverStroke, stretch: number): FlowArrow {
    const at = Math.min(Math.max(stretch, 0), stroke.points.length - 1.001)
    const index = Math.floor(at)
    const t = at - index
    const p0 = stroke.points[index]
    const p3 = stroke.points[index + 1]
    const [p1, p2] = controls(stroke.points, index)
    const u = 1 - t
    const x = u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x
    const y = u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y
    const dx = 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x)
    const dy = 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y)
    return { x, y, angle: (Math.atan2(dy, dx) * 180) / Math.PI }
}
