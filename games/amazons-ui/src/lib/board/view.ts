import { columnName, columnOf, rowOf, SIDE, type Square } from '@tabletop/amazons'
import type { Point } from '@tabletop/common'

// A square's width in board units.
export const CELL = 40
// Seen from the near side of the table, a square's depth shows at this share of its width.
export const TILT = 0.75
export const FLAT = 1

// Heights and widths as shares of a square's width.
// The wall round the squares: how wide, and how high it stands above them.
export const RIM_WIDTH = 0.58
export const WALL_HEIGHT = 0.3
// Room above the squares for the wall's top, its corners standing proud and the leaves over it.
export const WALL_TOP = 0.4
// How far the board's plinth stands above the table.
export const BOARD_DEPTH = 0.3
// The tallest an amazon stands, which the far row needs room above it for.
export const PIECE_TOP = 1.2

// Coordinate labels are carved into the wall's top, this tall in board units.
export const LABEL_SIZE = 15
// Room round everything, and below for the zoom controls and toggles in the bottom corners.
const MARGIN = 8
const CONTROLS_ROOM = 30

export type Box = { x: number; y: number; width: number; height: number }
export type Label = { key: string; text: string; at: Point }

export type QuarterTurns = 0 | 1 | 2 | 3
const QUARTER_TURNS: readonly QuarterTurns[] = [0, 1, 2, 3]

// The quarter turns a stored preference names; the preference's schema holds it to 0-3.
export function quarterTurnsOf(turns: number): QuarterTurns {
    return QUARTER_TURNS.find((turn) => turn === turns) ?? 0
}

// The board as one view shows it: seen from the near side of the table at `tilt` (1 is straight
// down), turned `quarterTurns` quarter turns. Plan coordinates are in squares from the board's
// near left corner as White sees it: x along the files, y up the ranks.
export class BoardView {
    readonly rise: number
    readonly flat: boolean
    readonly frame: Box
    readonly viewBox: string
    readonly labels: readonly Label[]
    // The board's plan at the squares' level, the wall included; its top's picture, which in the
    // tilted view reaches up over the far wall; and the face of its plinth below the near edge.
    readonly plan: Box
    readonly top: Box
    readonly face: Box

    constructor(
        readonly tilt: number,
        readonly quarterTurns: QuarterTurns
    ) {
        this.rise = Math.sqrt(1 - tilt * tilt)
        this.flat = tilt === FLAT
        const r = RIM_WIDTH * CELL
        const span = (SIDE + 2 * RIM_WIDTH) * CELL
        this.plan = { x: -r, y: -r * tilt, width: span, height: span * tilt }
        const above = this.lift(WALL_TOP)
        this.top = { ...this.plan, y: this.plan.y - above, height: this.plan.height + above }
        this.face = {
            x: -r,
            y: this.plan.y + this.plan.height,
            width: span,
            height: this.lift(BOARD_DEPTH)
        }
        this.labels = this.makeLabels()
        this.frame = this.makeFrame()
        this.viewBox = `${round(this.frame.x)} ${round(this.frame.y)} ${round(this.frame.width)} ${round(this.frame.height)}`
    }

    // A point of the board's plan on screen, `height` squares above the board's top.
    at(x: number, y: number, height = 0): Point {
        const [u, w] = this.turn(x, y)
        return { x: u * CELL, y: w * CELL * this.tilt - this.lift(height) }
    }

    centre(square: Square, height = 0): Point {
        return this.at(columnOf(square) + 0.5, rowOf(square) + 0.5, height)
    }

    // A height in squares, on screen.
    lift(height: number): number {
        return height * CELL * this.rise
    }

    // The square's place counted on screen, from the top left: its column and its row.
    screenCell(square: Square): { column: number; row: number } {
        const [u, w] = this.turn(columnOf(square) + 0.5, rowOf(square) + 0.5)
        return { column: Math.floor(u), row: Math.floor(w) }
    }

    // The four corners of a square inset `inset` squares, round from its plan's near left corner.
    squareCorners(square: Square, inset = 0): Point[] {
        const a = columnOf(square) + inset
        const b = columnOf(square) + 1 - inset
        const c = rowOf(square) + inset
        const d = rowOf(square) + 1 - inset
        return [this.at(a, c), this.at(b, c), this.at(b, d), this.at(a, d)]
    }

    // Nearer the viewer sorts later; ties go left to right.
    depthOf(square: Square): number {
        const p = this.centre(square)
        return p.y * 1000 + p.x
    }

    private turn(x: number, y: number): [number, number] {
        const n = SIDE
        switch (this.quarterTurns) {
            case 0:
                return [x, n - y]
            case 1:
                return [y, x]
            case 2:
                return [n - x, y]
            case 3:
                return [n - y, n - x]
        }
    }

    // Letters along one end of the files and numbers along one end of the ranks, carved in the
    // wall's top: at whichever end lies nearest you, and on your left.
    private makeLabels(): Label[] {
        const n = SIDE
        const middle = RIM_WIDTH / 2
        const towards = (dx: number, dy: number) => {
            const from = this.at(0, 0)
            const to = this.at(dx, dy)
            return to.y - from.y + from.x - to.x
        }
        const fileEnd = towards(0, -1) > towards(0, 1) ? -middle : n + middle
        const rankEnd = towards(-1, 0) > towards(1, 0) ? -middle : n + middle
        const labels: Label[] = []
        for (let i = 0; i < n; i += 1) {
            labels.push(
                {
                    key: `f-${i}`,
                    text: columnName(i),
                    at: this.at(i + 0.5, fileEnd, WALL_HEIGHT)
                },
                { key: `r-${i}`, text: `${i + 1}`, at: this.at(rankEnd, i + 0.5, WALL_HEIGHT) }
            )
        }
        return labels
    }

    private makeFrame(): Box {
        const plan = this.plan
        const left = plan.x - MARGIN
        const upper = plan.y - this.lift(PIECE_TOP) - MARGIN
        const right = plan.x + plan.width + MARGIN
        const bottom = this.face.y + this.face.height + MARGIN + CONTROLS_ROOM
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

export function boardView(flat: boolean, quarterTurns: QuarterTurns): BoardView {
    const key = `${flat}-${quarterTurns}`
    let view = VIEWS.get(key)
    if (view === undefined) {
        view = new BoardView(flat ? FLAT : TILT, quarterTurns)
        VIEWS.set(key, view)
    }
    return view
}
