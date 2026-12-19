import {
    CellShape,
    geometryOf,
    type BoardStyle,
    type Cell,
    type Geometry,
    type Layout
} from '@tabletop/kings-valley'
import { cellGrounds } from './grounds.js'
import type { Point } from '@tabletop/common'

// A cell's width in board units: a square's side, a hexagon's width across its flats.
export const CELL = 40
// Seen from the near side of the table, the board's depth shows at this share of its width.
export const TILT = 0.75
export const FLAT = 1

// Heights and widths as shares of a cell's width.
// The carved border round the cells, level with them.
export const RIM_WIDTH = 0.55
// How far the board's plinth stands above the table.
export const BOARD_DEPTH = 0.28
// The tallest a piece stands, which the far row needs room above it for.
export const PIECE_TOP = 1.15
// A board's picture drawn as the tilted view sees it shows its ground standing up, as high as
// this above the board's top, a wall round the throne room's floor the highest; the picture
// reaches that far up past the board's top.
export const RAISED = 0.16

// Coordinate labels are carved into the border, this tall in board units.
export const LABEL_SIZE = 13
// Room round everything, and below for the zoom controls and toggles in the bottom corners.
const MARGIN = 8
const CONTROLS_ROOM = 30
// The board's shadow on the table falls away from the sun, down and to the right on screen by
// this much of a cell, and fades out over this much beyond the board's edge.
export const SHADOW_SHIFT = { x: 0.2, y: 0.26 }
export const SHADOW_SPREAD = 0.5
// Where the fading shadow is too faint to see, short of the spread's end. The frame holds it all:
// anything beyond the frame is clipped once the board fills its space, a hard edge on the table.
const SHADOW_REACH = 0.45

// How much deeper a unit nearer lies, against a unit to the right.
export const ROW_DEPTH = 1000

export type Box = { x: number; y: number; width: number; height: number }
export type Label = { key: string; text: string; at: Point }
// A side face of the plinth, as the tilted view shows it: its outline on screen and how directly
// it faces the viewer, 1 square on.
export type Face = { path: string; facing: number }

// A hexagon's corners, round from its right, for a cell one wide across its flats.
const HEX_CORNER = 1 / Math.sqrt(3)
const HEX_ANGLES = Array.from({ length: 6 }, (_, k) => Math.PI / 6 + (k * Math.PI) / 3)

// The board's outline on its plan, round from its near left corner: the cells' outline grown by
// the border. Square boards are square; the hex board is a rhombus leaning left.
export function boardOutline(geometry: Geometry): Point[] {
    const middle = (geometry.size - 1) / 2
    if (geometry.shape === CellShape.Square) {
        const half = middle + 0.5 + RIM_WIDTH
        return [
            { x: -half, y: -half },
            { x: half, y: -half },
            { x: half, y: half },
            { x: -half, y: half }
        ]
    }
    // The rhombus through the corner cells' centres, each side moved out past the hexagons.
    const corner = (column: number, row: number) => geometry.cells[column + row * geometry.size]
    const last = geometry.size - 1
    const centres = [corner(0, 0), corner(last, 0), corner(last, last), corner(0, last)]
    const reach = 0.5 + RIM_WIDTH
    const sides = centres.map((a, k) => {
        const b = centres[(k + 1) % 4]
        const length = Math.hypot(b.x - a.x, b.y - a.y)
        // The outward normal of a side wound anticlockwise.
        const n = { x: (b.y - a.y) / length, y: -(b.x - a.x) / length }
        return {
            a: { x: a.x + n.x * reach, y: a.y + n.y * reach },
            d: { x: b.x - a.x, y: b.y - a.y }
        }
    })
    return sides.map((side, k) => {
        const previous = sides[(k + 3) % 4]
        // Where the previous side's line meets this one's.
        const cross = previous.d.x * side.d.y - previous.d.y * side.d.x
        const t =
            ((side.a.x - previous.a.x) * side.d.y - (side.a.y - previous.a.y) * side.d.x) / cross
        return { x: previous.a.x + previous.d.x * t, y: previous.a.y + previous.d.y * t }
    })
}

// How far the hex board is turned round on the table, in degrees anticlockwise, when it is stood
// up: its rhombus then stands as a tall diamond, two thirds as wide, which suits a phone held
// upright. A sixth of a turn keeps the hexagons' corners up and the lines at the headings the
// pieces' looks are drawn at.
export const UPRIGHT_TURN = -60

// A point of the plan turned round the valley by `degrees` anticlockwise.
export function turnPoint(p: Point, degrees: number): Point {
    if (degrees === 0) return p
    const a = (degrees * Math.PI) / 180
    const c = Math.cos(a)
    const s = Math.sin(a)
    return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}

// The board as one view shows it: seen from the near side of the table at `tilt` (1 is straight
// down), from the light side, or from the dark side when `turned`; the hex board stood up as a
// diamond when `upright`. Plan coordinates are in cell widths from the valley: x to the right and
// y away from the light side.
export class BoardView {
    readonly rise: number
    readonly flat: boolean
    readonly upright: boolean
    // How far the plan is turned round on screen, in degrees anticlockwise.
    readonly turn: number
    readonly geometry: Geometry
    readonly frame: Box
    readonly viewBox: string
    readonly labels: readonly Label[]
    // The board's top, border included, on screen, and its outline.
    readonly top: Box
    readonly outline: string
    // The plinth's sides that face the viewer, in the tilted view.
    readonly faces: readonly Face[]
    // How high each cell's ground lies against the board's top, in cells: lower where a board's
    // look sinks it under water.
    readonly grounds: readonly number[]

    constructor(
        readonly layout: Layout,
        readonly tilt: number,
        readonly turned: boolean,
        upright = false,
        style?: BoardStyle
    ) {
        this.grounds = cellGrounds(layout, style)
        this.rise = Math.sqrt(1 - tilt * tilt)
        this.flat = tilt === FLAT
        this.geometry = geometryOf(layout)
        this.upright = upright && this.geometry.shape === CellShape.Hex
        this.turn = planTurn(this.upright, turned)
        const corners = boardOutline(this.geometry).map((p) => this.at(p.x, p.y))
        this.outline = pathOf(corners)
        const xs = corners.map((p) => p.x)
        const ys = corners.map((p) => p.y)
        this.top = {
            x: Math.min(...xs),
            y: Math.min(...ys),
            width: Math.max(...xs) - Math.min(...xs),
            height: Math.max(...ys) - Math.min(...ys)
        }
        this.faces = this.flat ? [] : this.makeFaces(corners)
        this.labels = this.makeLabels()
        this.frame = this.makeFrame()
        this.viewBox = `${round(this.frame.x)} ${round(this.frame.y)} ${round(this.frame.width)} ${round(this.frame.height)}`
    }

    get shape(): CellShape {
        return this.geometry.shape
    }

    // A point of the board's plan on screen, `height` cells above the board's top.
    at(x: number, y: number, height = 0): Point {
        const p = turnPoint({ x, y }, this.turn)
        return { x: p.x * CELL, y: -p.y * CELL * this.tilt - this.lift(height) }
    }

    // A cell's middle on its ground, or `height` cells above it.
    centre(cell: Cell, height = 0): Point {
        const { x, y } = this.geometry.cells[cell]
        return this.at(x, y, height + this.grounds[cell])
    }

    // A height in cells, on screen.
    lift(height: number): number {
        return height * CELL * this.rise
    }

    // A cell's outline, inset `inset` of a cell width from its edges.
    cellCorners(cell: Cell, inset = 0): Point[] {
        const { x, y } = this.geometry.cells[cell]
        const ground = this.grounds[cell]
        if (this.shape === CellShape.Square) {
            const h = 0.5 - inset
            return [
                this.at(x - h, y - h, ground),
                this.at(x + h, y - h, ground),
                this.at(x + h, y + h, ground),
                this.at(x - h, y + h, ground)
            ]
        }
        const r = HEX_CORNER * (1 - 2 * inset)
        return HEX_ANGLES.map((angle) =>
            this.at(x + r * Math.cos(angle), y + r * Math.sin(angle), ground)
        )
    }

    // Nearer the viewer sorts later; ties go left to right.
    depthOf(cell: Cell): number {
        return this.depthAt(this.centre(cell))
    }

    // Nearer rows deeper, and along a row to the right: a whole unit nearer outweighs anything
    // across the board.
    depthAt(p: Point): number {
        return p.y * ROW_DEPTH + p.x
    }

    // The way from one cell to another on screen, in the board's plane: dx to the right, dy
    // towards you, one long.
    heading(from: Cell, to: Cell): Point {
        const a = this.centre(from)
        const b = this.centre(to)
        const dx = b.x - a.x
        const dy = (b.y - a.y) / this.tilt
        const length = Math.hypot(dx, dy)
        return { x: dx / length, y: dy / length }
    }

    // The board's sides facing the viewer drop to the table: each edge of the outline whose
    // outside lies towards the near side of the screen.
    private makeFaces(corners: Point[]): Face[] {
        const depth = this.lift(BOARD_DEPTH)
        const faces: Face[] = []
        corners.forEach((a, k) => {
            const b = corners[(k + 1) % corners.length]
            // The outline runs anticlockwise on the plan, which the screen's y flips to clockwise,
            // so an edge's outside lies to its left on screen.
            const nx = b.y - a.y
            const ny = -(b.x - a.x)
            const length = Math.hypot(nx, ny)
            const facing = -ny / length
            if (facing <= 0.01) return
            faces.push({
                path: pathOf([a, b, { x: b.x, y: b.y + depth }, { x: a.x, y: a.y + depth }]),
                facing
            })
        })
        return faces
    }

    // The files' letters along the near edge and the rows' numbers along the left, carved into the
    // border, just beyond the cells nearest each.
    private makeLabels(): Label[] {
        const geometry = this.geometry
        const n = geometry.size
        const gap = 0.5 + RIM_WIDTH * 0.5
        const nearRow = this.turned ? n - 1 : 0
        const leftColumn = this.turned ? n - 1 : 0
        const away = this.turned ? -1 : 1
        const labels: Label[] = []
        const letterStep = this.planStep(geometry, 0, -away)
        const numberStep = this.planStep(geometry, -away, 0)
        for (let i = 0; i < n; i += 1) {
            const file = geometry.cells[i + nearRow * n]
            const rank = geometry.cells[leftColumn + i * n]
            const name = geometry.name(i)
            labels.push(
                {
                    key: `f-${i}`,
                    text: name.slice(0, 1),
                    at: this.at(file.x + letterStep.x * gap, file.y + letterStep.y * gap)
                },
                {
                    key: `r-${i}`,
                    text: `${i + 1}`,
                    at: this.at(rank.x + numberStep.x * gap, rank.y + numberStep.y * gap)
                }
            )
        }
        return labels
    }

    // A step out of the board across its edge, on the plan, one long: down the files on the hex
    // board run aslant, so the step leaves square to the edge.
    private planStep(geometry: Geometry, dColumn: number, dRow: number): Point {
        if (geometry.shape === CellShape.Square) return { x: dColumn, y: dRow }
        const origin = geometry.cells[geometry.valley]
        const across = geometry.cells[geometry.valley + 1]
        const up = geometry.cells[geometry.valley + geometry.size]
        if (dColumn !== 0) {
            const x = (across.x - origin.x) * dColumn
            const y = (across.y - origin.y) * dColumn
            // Square to the side the rows' ends lie along, which runs as `up` does.
            const side = { x: up.x - origin.x, y: up.y - origin.y }
            const length = Math.hypot(side.x, side.y)
            const n = { x: side.y / length, y: -side.x / length }
            const sign = Math.sign(n.x * x + n.y * y)
            return { x: n.x * sign, y: n.y * sign }
        }
        return { x: 0, y: dRow }
    }

    // Above the board, room for the far row's pieces: a piece's height over the line their border
    // runs along. The hex board stood up rises to a point well above its farthest cell, which
    // needs no more room than the point itself.
    private makeFrame(): Box {
        const top = this.top
        const reach = {
            left: (SHADOW_REACH - SHADOW_SHIFT.x) * CELL,
            right: (SHADOW_REACH + SHADOW_SHIFT.x) * CELL,
            up: (SHADOW_REACH - SHADOW_SHIFT.y) * CELL * this.tilt,
            down: (SHADOW_REACH + SHADOW_SHIFT.y) * CELL * this.tilt
        }
        const left = top.x - Math.max(MARGIN, reach.left)
        const farthest = Math.min(...this.geometry.cells.map((cell) => this.at(cell.x, cell.y).y))
        const farEdge = farthest - (0.5 + RIM_WIDTH) * CELL * this.tilt
        const upper = Math.min(
            top.y - Math.max(MARGIN, reach.up),
            farEdge - this.lift(PIECE_TOP) - MARGIN
        )
        const right = top.x + top.width + Math.max(MARGIN, reach.right)
        const bottom =
            top.y +
            top.height +
            this.lift(BOARD_DEPTH) +
            Math.max(MARGIN + CONTROLS_ROOM, reach.down)
        return { x: left, y: upper, width: right - left, height: bottom - upper }
    }
}

export function round(value: number): number {
    return Math.round(value * 100) / 100
}

export function pathOf(points: readonly Point[]): string {
    return `M${points.map((p) => `${round(p.x)} ${round(p.y)}`).join(' L')} Z`
}

const VIEWS = new Map<string, BoardView>()

// How far a view turns the plan round: half round from the far side, and a sixth more for the hex
// board stood up.
export function planTurn(upright: boolean, turned: boolean): number {
    return (upright ? UPRIGHT_TURN : 0) + (turned ? 180 : 0)
}

export function boardView(
    layout: Layout,
    flat: boolean,
    turned: boolean,
    upright = false,
    style?: BoardStyle
): BoardView {
    const key = `${layout}-${flat}-${turned}-${upright}-${style}`
    let view = VIEWS.get(key)
    if (view === undefined) {
        view = new BoardView(layout, flat ? FLAT : TILT, turned, upright, style)
        VIEWS.set(key, view)
    }
    return view
}
