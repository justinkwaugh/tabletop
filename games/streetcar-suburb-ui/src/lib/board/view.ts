import { TOWN, type Cell, type CornerId, type EdgeId } from '@tabletop/streetcar-suburb'
import type { BoundingBox, Point } from '@tabletop/common'

// A space's width across its flats, in board units.
export const CELL = 40
// Seen from the near side of the table, the board's depth shows at this share of its width.
export const TILT = 0.75
export const TOP_DOWN = 1

// Widths and heights as shares of a space's width. Streets run along every edge, and the board's
// plate reaches past the outer streets by a verge.
export const STREET = 0.17
export const VERGE = 0.3
export const PLATE_DEPTH = 0.16
// The tallest thing on the board, a building of three storeys, with room above it.
export const TALLEST = 1.05

export const LABEL_SIZE = 12
const MARGIN = 8
// Room below for the zoom controls and the view menu in the bottom corners.
const CONTROLS_ROOM = 30
export const SHADOW_SHIFT = { x: 0.16, y: 0.22 }
const SHADOW_REACH = 0.4

export type Label = { key: string; text: string; at: Point }
export type Face = { path: string; facing: number }

// The board's outline round its outer edges, anticlockwise on the plan, as corner ids.
function perimeterLoop(): CornerId[] {
    const outer = TOWN.sides.filter((side) => side.cells.length === 1)
    const next = new Map<CornerId, CornerId>()
    for (const side of outer) {
        // A side runs anticlockwise round its one space, so round the board too.
        next.set(side.corners[0], side.corners[1])
    }
    const start = outer[0].corners[0]
    const loop = [start]
    for (let at = next.get(start); at !== undefined && at !== start; at = next.get(at)) {
        loop.push(at)
    }
    return loop
}

// Each corner pushed out along its two sides' outward normals by `by`, mitred.
export function offsetOutline(points: readonly Point[], by: number): Point[] {
    const n = points.length
    return points.map((p, k) => {
        const before = points[(k + n - 1) % n]
        const after = points[(k + 1) % n]
        const normal = (a: Point, b: Point) => {
            const length = Math.hypot(b.x - a.x, b.y - a.y)
            return { x: (b.y - a.y) / length, y: -(b.x - a.x) / length }
        }
        const n1 = normal(before, p)
        const n2 = normal(p, after)
        const sum = { x: n1.x + n2.x, y: n1.y + n2.y }
        const scale = by / (1 + n1.x * n2.x + n1.y * n2.y)
        return { x: p.x + sum.x * scale, y: p.y + sum.y * scale }
    })
}

const PERIMETER = perimeterLoop().map((corner) => TOWN.corners[corner].at)
export const PLATE_PLAN = offsetOutline(PERIMETER, VERGE)

export class BoardView {
    readonly rise: number
    readonly topDown: boolean
    readonly frame: BoundingBox
    // The same, less the room below, where the controls stand beside the board.
    readonly closeFrame: BoundingBox
    readonly labels: readonly Label[]
    readonly plate: string
    readonly plateBox: BoundingBox
    readonly faces: readonly Face[]
    // The board's plane drawn flat: plan points at `plan`, squashed by the tilt as the ground is.
    readonly planTransform: string

    constructor(readonly tilt: number) {
        this.rise = Math.sqrt(1 - tilt * tilt)
        this.topDown = tilt === TOP_DOWN
        const corners = PLATE_PLAN.map((p) => this.at(p.x, p.y))
        this.plate = pathOf(corners)
        this.plateBox = boxOf(corners)
        this.faces = this.topDown ? [] : this.makeFaces(corners)
        this.planTransform = `scale(1 ${tilt})`
        this.labels = this.makeLabels()
        this.frame = this.makeFrame(CONTROLS_ROOM)
        this.closeFrame = this.makeFrame(0)
    }

    // Plan units are space widths from the board's middle, y away from the first player.
    at(x: number, y: number, height = 0): Point {
        return { x: x * CELL, y: -y * CELL * this.tilt - this.lift(height) }
    }

    // A point on the board's plane, inside `planTransform`: strokes there lie on the board,
    // narrower across the view as the ground is.
    plan(x: number, y: number): Point {
        return { x: x * CELL, y: -y * CELL }
    }

    centre(cell: Cell, height = 0): Point {
        const { x, y } = TOWN.cells[cell].at
        return this.at(x, y, height)
    }

    corner(corner: CornerId): Point {
        const { x, y } = TOWN.corners[corner].at
        return this.at(x, y)
    }

    edgeEnds(edge: EdgeId): [Point, Point] {
        const [a, b] = TOWN.edgeCorners(edge)
        return [this.corner(a), this.corner(b)]
    }

    lift(height: number): number {
        return height * CELL * this.rise
    }

    // The space's hexagon drawn in by `inset` space widths at its flats.
    hexagon(cell: Cell, inset = 0): Point[] {
        const { x, y } = TOWN.cells[cell].at
        const r = (1 / Math.sqrt(3)) * (1 - 2 * inset)
        return Array.from({ length: 6 }, (_, k) => {
            const angle = Math.PI / 6 + (k * Math.PI) / 3
            return this.at(x + r * Math.cos(angle), y + r * Math.sin(angle))
        })
    }

    // Nearer the viewer is drawn later.
    depthOf(cell: Cell): number {
        const p = this.centre(cell)
        return p.y * 1000 + p.x
    }

    private makeFaces(corners: Point[]): Face[] {
        const depth = this.lift(PLATE_DEPTH)
        const faces: Face[] = []
        corners.forEach((a, k) => {
            const b = corners[(k + 1) % corners.length]
            // The outline runs anticlockwise on the plan, which the screen's y flips to clockwise,
            // so an edge's outside lies to its left on screen.
            const ny = -(b.x - a.x)
            const length = Math.hypot(b.y - a.y, ny)
            const facing = -ny / length
            if (facing <= 0.01) return
            faces.push({
                path: pathOf([a, b, { x: b.x, y: b.y + depth }, { x: a.x, y: a.y + depth }]),
                facing
            })
        })
        return faces
    }

    // Each row's letter left of its first space, and the column numbers along the near and far
    // rows.
    private makeLabels(): Label[] {
        const labels: Label[] = []
        const gap = 0.5 + VERGE * 0.6
        const rows = new Map<number, Cell[]>()
        TOWN.cells.forEach((place, cell) => {
            rows.set(place.row, [...(rows.get(place.row) ?? []), cell])
        })
        for (const [row, cells] of rows) {
            const first = TOWN.cells[cells[0]]
            labels.push({
                key: `row-${row}`,
                text: first.name.slice(0, 1),
                at: this.at(first.at.x - gap, first.at.y)
            })
        }
        const ends = [0, rows.size - 1]
        for (const row of ends) {
            const away = row === 0 ? -1 : 1
            for (const cell of rows.get(row) ?? []) {
                const place = TOWN.cells[cell]
                labels.push({
                    key: `column-${row}-${place.column}`,
                    text: `${place.column + 1}`,
                    at: this.at(place.at.x, place.at.y + away * gap * 0.95, away > 0 ? 0 : 0)
                })
            }
        }
        return labels
    }

    // Room above the far row for its tallest buildings, and round everything for the board's
    // shadow, the labels and, below, the controls.
    private makeFrame(controls: number): BoundingBox {
        const plate = this.plateBox
        // The labels sit on the verge, so only the plate's shadow needs room at the sides.
        const side = MARGIN + SHADOW_SHIFT.x * CELL
        const farRow = Math.min(...TOWN.cells.map((place) => this.at(place.at.x, place.at.y).y))
        const upper = Math.min(
            plate.y - MARGIN - LABEL_SIZE * this.tilt,
            farRow - this.lift(TALLEST) - MARGIN
        )
        const bottom =
            plate.y +
            plate.height +
            this.lift(PLATE_DEPTH) +
            Math.max(MARGIN + controls, (SHADOW_REACH + SHADOW_SHIFT.y) * CELL * this.tilt)
        return {
            x: plate.x - side,
            y: upper,
            width: plate.width + 2 * side,
            height: bottom - upper
        }
    }
}

export function round(value: number): number {
    return Math.round(value * 100) / 100
}

// The outline with each corner rounded off, starting `share` of the way along the edges at it.
export function roundedPathOf(points: readonly Point[], share: number): string {
    const along = (a: Point, b: Point) =>
        `${round(a.x + (b.x - a.x) * share)} ${round(a.y + (b.y - a.y) * share)}`
    const corners = points.map((p, k) => {
        const before = points[(k + points.length - 1) % points.length]
        const after = points[(k + 1) % points.length]
        return `${along(p, before)} Q${round(p.x)} ${round(p.y)} ${along(p, after)}`
    })
    return `M${corners.join(' L')} Z`
}

export function pathOf(points: readonly Point[]): string {
    return `M${points.map((p) => `${round(p.x)} ${round(p.y)}`).join(' L')} Z`
}

export function boxOf(points: readonly Point[]): BoundingBox {
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    return {
        x: Math.min(...xs),
        y: Math.min(...ys),
        width: Math.max(...xs) - Math.min(...xs),
        height: Math.max(...ys) - Math.min(...ys)
    }
}

const VIEWS = new Map<boolean, BoardView>()

export function boardView(topDown: boolean): BoardView {
    let view = VIEWS.get(topDown)
    if (view === undefined) {
        view = new BoardView(topDown ? TOP_DOWN : TILT)
        VIEWS.set(topDown, view)
    }
    return view
}
