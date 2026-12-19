// The board's plan for its pictures: which cell a point lies on and how far inside it, or how far
// in on the border; the cells the throne room marks; the Seven's star to inlay in the valley; and the
// board's shadow on the table. Only the /looks page runs this; rerun `pnpm run render-looks`
// after changing it.
import { CellShape, type Geometry } from '@tabletop/kings-valley'
import type { Point } from '@tabletop/common'
import { clamp, linear, rasterOf, smoothstep, type Raster } from './noise.js'
import { boardOutline, SHADOW_SHIFT, SHADOW_SPREAD, turnPoint } from '../view.js'

const HEX_NORMALS: readonly Point[] = [0, 1, 2].map((k) => ({
    x: Math.cos((k * Math.PI) / 3),
    y: Math.sin((k * Math.PI) / 3)
}))

// Where a point of the plan lies: on a cell, how far inside it, or on the border, how far in from
// the board's edge and how far out from the nearest cell.
export type Place =
    | { kind: 'cell'; cell: number; inside: number }
    | { kind: 'rim'; cell: number; inside: number; out: number }
    | { kind: 'off' }

// The board's plan, from the board's geometry: which cell a point lies on and how far inside it.
export class Floor {
    private readonly outline: Point[]

    constructor(readonly geometry: Geometry) {
        this.outline = boardOutline(geometry)
    }

    // The outline's bounds on screen, the plan turned round by `turn` degrees anticlockwise.
    bounds(turn = 0) {
        const corners = this.outline.map((p) => turnPoint(p, turn))
        const xs = corners.map((p) => p.x)
        const ys = corners.map((p) => p.y)
        return {
            left: Math.min(...xs),
            right: Math.max(...xs),
            bottom: Math.min(...ys),
            top: Math.max(...ys)
        }
    }

    edge(x: number, y: number): number {
        return Floor.polygonDistance(x, y, this.outline)
    }

    place(x: number, y: number): Place {
        const edge = this.edge(x, y)
        if (edge > 0) return { kind: 'off' }
        const { cell, inside } = this.nearest(x, y)
        if (inside >= 0) return { kind: 'cell', cell, inside }
        return { kind: 'rim', cell, inside: -edge, out: -inside }
    }

    // The cell nearest a point, and how far inside it the point lies, negative outside.
    nearest(x: number, y: number): { cell: number; inside: number } {
        let best = 0
        let near = Infinity
        this.geometry.cells.forEach((c, i) => {
            const d = (c.x - x) ** 2 + (c.y - y) ** 2
            if (d < near) {
                near = d
                best = i
            }
        })
        return { cell: best, inside: this.insideOf(best, x, y) }
    }

    // How far inside a cell a point lies, negative outside, measured square to its sides.
    insideOf(cell: number, x: number, y: number): number {
        const c = this.geometry.cells[cell]
        const dx = x - c.x
        const dy = y - c.y
        return this.geometry.shape === CellShape.Square
            ? 0.5 - Math.max(Math.abs(dx), Math.abs(dy))
            : 0.5 - Math.max(...HEX_NORMALS.map((n) => Math.abs(dx * n.x + dy * n.y)))
    }

    // The distance from a point to a polygon's edge, negative inside.
    private static polygonDistance(x: number, y: number, points: readonly Point[]): number {
        let d = Infinity
        let inside = false
        for (let i = 0, j = points.length - 1; i < points.length; j = i, i++) {
            const a = points[j]
            const b = points[i]
            const ex = b.x - a.x
            const ey = b.y - a.y
            const t = clamp(((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey))
            d = Math.min(d, Math.hypot(x - a.x - ex * t, y - a.y - ey * t))
            if (a.y > y !== b.y > y && x < a.x + ((y - a.y) * ex) / ey) inside = !inside
        }
        return inside ? -d : d
    }
}

// The Seven's star inlaid in the valley, seen from above: seven straight lines of gold, each
// running from one point to the third along, crossing in a lattice inside the gold ring; the
// long points filled with amber, and in the small heptagon at the middle a red rose of seven
// petals in gold. One point is aimed straight up the board as first seen. What lies at a point,
// or undefined for the black marble it is set in.
export type StarInlay = 'gold' | 'amber' | 'rose' | undefined

const STAR_POINTS = 7
const STAR_SECTOR = (2 * Math.PI) / STAR_POINTS
// The roundel's radius inside its ring, where the points touch, and the lines' half width, in
// the roundel's own measure.
const STAR_TIP = 0.97
const STAR_LINE = 0.03
// How far each line passes from the middle, joining a point to the third along.
const STAR_REACH = STAR_TIP * Math.cos((3 * Math.PI) / STAR_POINTS)
// Where the outline's notches between the points lie, as far out as the lines cross.
const STAR_NOTCH = STAR_REACH / Math.cos((2 * Math.PI) / STAR_POINTS)

export function starInlay(x: number, y: number): StarInlay {
    const px = x / 0.42
    const py = y / 0.42
    const u = Math.hypot(px, py)
    let outside = 0
    for (let k = 0; k < STAR_POINTS; k++) {
        const a = Math.PI / 2 + Math.PI / STAR_POINTS + k * STAR_SECTOR
        const s = px * Math.cos(a) + py * Math.sin(a) - STAR_REACH
        if (Math.abs(s) < STAR_LINE) return 'gold'
        if (s > 0) outside++
    }
    // Folded into the half sector by the nearest point: out along it, and across it.
    const t = Math.atan2(py, px) - Math.PI / 2
    const phi = Math.abs(t - Math.round(t / STAR_SECTOR) * STAR_SECTOR)
    if (outside === 0) {
        const petal =
            STAR_REACH * 1.05 * (0.55 + 0.45 * Math.sqrt(Math.cos((phi * STAR_POINTS) / 2)))
        return u < petal ? 'rose' : 'gold'
    }
    // The points themselves, past the kites between them: inside the outline, and outside
    // only the two lines either side of the point's own axis.
    const along = u * Math.cos(phi)
    const across = u * Math.sin(phi)
    const vx = STAR_NOTCH * Math.cos(Math.PI / STAR_POINTS) - STAR_TIP
    const vy = STAR_NOTCH * Math.sin(Math.PI / STAR_POINTS)
    const edge = ((along - STAR_TIP) * vy - across * vx) / Math.hypot(vx, vy)
    if (outside === 2 && edge < 0 && along > STAR_REACH * 1.6) return 'amber'
    return undefined
}

// Which cells are dark slate, as Logy Games' boards mark them: on the square boards a ring of
// eight round the valley, every cell two steps from it, the kings' first cells among them; on the
// hex board two stripes down the files either side of the valley's, B2–B4 and D2–D4. Either way
// a board turned half round shows the same.
export function isDark(geometry: Geometry, cell: number): boolean {
    const mid = (geometry.size - 1) / 2
    const dc = Math.abs(geometry.columnOf(cell) - mid)
    const dr = Math.abs(geometry.rowOf(cell) - mid)
    if (geometry.shape === CellShape.Hex) return dc === 1 && dr <= 1
    return dc + dr === 2
}

// The Labyrinth's boards outline the classic board's 5×5 in their middle with a strip inlaid in
// the joints round it.
const CLASSIC_HALF = 2.5

// How far a point lies from the line round the Labyrinth boards' middle 5×5; on other boards,
// always far.
export function outlineDistance(geometry: Geometry, x: number, y: number): number {
    if (geometry.shape !== CellShape.Square || geometry.size <= 5) return Infinity
    const out = Math.max(Math.abs(x), Math.abs(y))
    const along = Math.min(Math.abs(x), Math.abs(y))
    return Math.max(Math.abs(out - CLASSIC_HALF), along - CLASSIC_HALF)
}

// The board's shadow on the table, cast away from the sun, a picture of the plan with room round
// it.
export const SHADOW_ROOM = 1
export function drawBoardShadow(geometry: Geometry, pixels: number, turn = 0): Raster {
    const floor = new Floor(geometry)
    const { left, right, bottom, top } = floor.bounds(turn)
    const width = Math.round((right - left + 2 * SHADOW_ROOM) * pixels)
    const height = Math.round((top - bottom + 2 * SHADOW_ROOM) * pixels)
    return rasterOf(width, height, 0, 0, (i, j) => {
        const x = left - SHADOW_ROOM + (i + 0.5) / pixels - SHADOW_SHIFT.x
        const y = top + SHADOW_ROOM - (j + 0.5) / pixels + SHADOW_SHIFT.y
        const p = turnPoint({ x, y }, -turn)
        const outside = Math.max(0, floor.edge(p.x, p.y))
        return [linear('#0a0806'), 0.6 * (1 - smoothstep(0, SHADOW_SPREAD, outside))]
    })
}
