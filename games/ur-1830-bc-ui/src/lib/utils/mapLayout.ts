import {
    KINGDOM_IDS,
    NATIONS,
    PRINTED_CANALS,
    RIVER_COURSES,
    RIVER_IDS,
    RiverId,
    canalEnds,
    canalId,
    hex,
    homeland,
    type CanalId,
    type HexId,
    type KingdomId,
    type NationId
} from '@tabletop/ur-1830-bc'
import type { Point } from '@tabletop/common'
import {
    HEX_RADIUS,
    cellPoints,
    cellSides,
    corner,
    hexCentre,
    hexEdges,
    mapCells,
    pointAlong,
    riverStroke,
    riverStrokes,
    type MapCell
} from './hexGeometry.js'
import { SOURCE_STRETCH } from './waterScript.js'

export const RIVER_WIDTH = 23
export const CANAL_WIDTH = 7

// Every canal on the map, the board's own and those dug since, from area centre to area centre.
export function canalLines(dug: readonly CanalId[]): { id: CanalId; a: Point; b: Point }[] {
    return [...PRINTED_CANALS, ...dug].map((id) => {
        const [a, b] = canalEnds(id).map(hexCentre)
        return { id, a, b }
    })
}

export const MAP_CELLS = mapCells()

export function cellPath(cell: MapCell): string {
    return `M${cellPoints(cell.centre).replaceAll(' ', ' L')} Z`
}

const kingdomOf = (cell: MapCell) => hex(cell.hexId ?? cell.nearest).kingdom

function toward(point: Point, target: Point, distance: number): Point {
    const dx = target.x - point.x
    const dy = target.y - point.y
    const length = Math.hypot(dx, dy)
    return { x: point.x + (dx / length) * distance, y: point.y + (dy / length) * distance }
}

// `land` takes in the half areas at the sides, so the state's border runs out to the frame;
// `areas` is only the areas in play, the land a spotlight on the state lights.
export type StateOutline = { kingdomId: KingdomId; land: string; areas: string; rim: string }

// Each state's land, and the hex sides where it meets another state or the frame.
export function stateOutlines(): StateOutline[] {
    const sides = cellSides(MAP_CELLS)
    return KINGDOM_IDS.map((kingdomId) => {
        const land = MAP_CELLS.filter((cell) => kingdomOf(cell) === kingdomId)
            .map(cellPath)
            .join(' ')
        const areas = MAP_CELLS.filter(
            (cell) => cell.hexId !== undefined && kingdomOf(cell) === kingdomId
        )
            .map(cellPath)
            .join(' ')
        const rim = sides
            .filter(
                (side) => (kingdomOf(side.a) === kingdomId) !== (kingdomOf(side.b) === kingdomId)
            )
            .map(
                (side) =>
                    `M${side.from.x.toFixed(1)},${side.from.y.toFixed(1)} L${side.to.x.toFixed(1)},${side.to.y.toFixed(1)}`
            )
            .join(' ')
        return { kingdomId, land, areas, rim }
    })
}

// Where the board puts its fish, in stretches down each river.
const FISH_PLACES: Record<string, number[]> = {
    [RiverId.One]: [1.5, 5.5],
    [RiverId.Two]: [1.5, 3.5],
    [RiverId.Three]: [1.6],
    lower: [0.6, 3.5],
    mouth: [0.5]
}

export function fishPlaces() {
    return riverStrokes().flatMap((river) =>
        (FISH_PLACES[river.id] ?? []).map((stretch) => pointAlong(river, stretch))
    )
}

// Above the river on the sides, to its left at the top: 1 is the right bank looking downstream.
const NUMBER_SIDE: Record<RiverId, 1 | -1> = {
    [RiverId.One]: -1,
    [RiverId.Two]: 1,
    [RiverId.Three]: 1
}
// How far past its drop; river 2's sits higher, clear of the canals across its area.
const NUMBER_PAST: Record<RiverId, number> = {
    [RiverId.One]: 0.2,
    [RiverId.Two]: 0.15,
    [RiverId.Three]: 0.2
}

// How far from `at`, heading `out`, the edge of the hex round `centre` is.
function distanceToHexEdge(at: Point, out: Point, centre: Point): number {
    const corners = [0, 1, 2, 3, 4, 5].map((index) => corner(centre, index))
    let reach = HEX_RADIUS
    corners.forEach((from, index) => {
        const to = corners[(index + 1) % 6]
        const ex = to.x - from.x
        const ey = to.y - from.y
        const cross = out.x * ey - out.y * ex
        if (Math.abs(cross) < 1e-9) return
        const t = ((from.x - at.x) * ey - (from.y - at.y) * ex) / cross
        const u = ((from.x - at.x) * out.y - (from.y - at.y) * out.x) / cross
        if (t > 0 && u >= 0 && u <= 1) reach = Math.min(reach, t)
    })
    return reach
}

// A river's number: a little in from the board's edge, past its drop, halfway between the
// river's bank and the edge of the area it comes in through.
function riverNumberPlace(riverId: RiverId): Point {
    const side = NUMBER_SIDE[riverId]
    const at = pointAlong(riverStroke(riverId), SOURCE_STRETCH[riverId] + NUMBER_PAST[riverId])
    const turn = (at.angle * Math.PI) / 180
    const out = { x: -Math.sin(turn) * side, y: Math.cos(turn) * side }
    const reach = distanceToHexEdge(at, out, hexCentre(RIVER_COURSES[riverId][0]))
    const bank = (RIVER_WIDTH / 2 + reach) / 2
    return { x: at.x + out.x * bank, y: at.y + out.y * bank }
}

export function riverNumberPlaces(): { riverId: RiverId; at: Point }[] {
    return RIVER_IDS.map((riverId) => ({ riverId, at: riverNumberPlace(riverId) }))
}

// A nation's homeland areas; the half areas at the sides are never in it.
export function nationLand(nationId: NationId): string {
    const hexIds = new Set<HexId>(homeland(nationId))
    return MAP_CELLS.filter((cell) => cell.hexId !== undefined && hexIds.has(cell.hexId))
        .map(cellPath)
        .join(' ')
}

const EDGES = hexEdges()
const RIM_INSET = 6

// A homeland's rim, drawn just inside it.
export function nationRim(hexIds: Set<HexId>): { a: Point; b: Point }[] {
    return EDGES.flatMap((edge) => {
        const inside = [edge.hexId, edge.neighbourId].filter(
            (hexId): hexId is HexId => hexId !== undefined && hexIds.has(hexId)
        )
        const outside =
            edge.neighbourId === undefined ||
            !(hexIds.has(edge.hexId) && hexIds.has(edge.neighbourId))
        if (inside.length !== 1 || !outside) return []
        const centre = hexCentre(inside[0])
        return [
            {
                a: toward(edge.from, centre, RIM_INSET),
                b: toward(edge.to, centre, RIM_INSET)
            }
        ]
    })
}

// Names the board sets on two lines in the middle of their area.
const STACKED: Partial<Record<NationId, string[]>> = { barahshum: ['BARAH', 'SHUM'] }

export type NationLabel = { x: number; y: number; angle: number; onCanal: boolean; lines: string[] }

// A homeland joined by the board's own canal is named along it; any other across its middle.
export function nationLabel(nationId: NationId): NationLabel {
    const land = homeland(nationId)
    const centres = land.map(hexCentre)
    const name = NATIONS[nationId].name.toUpperCase()
    const onCanal =
        land.length > 1 &&
        land.slice(1).every((hexId, index) => PRINTED_CANALS.includes(canalId(land[index], hexId)))
    if (onCanal) {
        const first = centres[0]
        const last = centres[centres.length - 1]
        let angle = (Math.atan2(last.y - first.y, last.x - first.x) * 180) / Math.PI
        if (angle > 90) angle -= 180
        if (angle <= -90) angle += 180
        return {
            x: (first.x + last.x) / 2,
            y: (first.y + last.y) / 2,
            angle,
            onCanal,
            lines: [name]
        }
    }
    const x = centres.reduce((sum, point) => sum + point.x, 0) / centres.length
    const y = centres.reduce((sum, point) => sum + point.y, 0) / centres.length
    const stacked = STACKED[nationId]
    if (stacked) return { x, y: y - 3, angle: 0, onCanal, lines: stacked }
    return { x, y: y + (land.length > 1 ? 4 : 8), angle: 0, onCanal, lines: [name] }
}
