import { squaresPerSide, type BoardSize, type Square } from '@tabletop/ponte-del-diavolo'

// A square's width in board units.
export const CELL = 40
// Seen from the near side of the table, a square's depth shows at this share of its width.
export const TILT = 0.75
export const FLAT = 1

// Heights, as shares of a square's width, above the lagoon's bed.
// A tile's top stands this high.
export const TILE_HEIGHT = 0.28
// The water stands this far up the tiles and the walls.
export const WATER_LEVEL = 0.13
// The board's rim is a stone wall coped level with the tiles' tops, this wide.
export const RIM_HEIGHT = TILE_HEIGHT
export const RIM_WIDTH = 0.42
// How far below the lagoon's bed the table lies: the board's thickness beneath it.
export const BASE_DEPTH = 0.22
// The tallest a bridge reaches above the water.
export const BRIDGE_TOP = 0.95

// Coordinate labels: their size, and their gap from the board's outline on screen, in board
// units.
export const LABEL_SIZE = 15
const LABEL_GAP = 8
// Room round everything, and below for the zoom controls and toggles in the bottom corners,
// which would otherwise cover the letters when the board fills the height.
const MARGIN = 6
const CONTROLS_ROOM = 34

export type Point = { x: number; y: number }
export type Box = { x: number; y: number; width: number; height: number }
export type Label = { key: string; text: string; at: Point }

export type QuarterTurns = 0 | 1 | 2 | 3
const QUARTER_TURNS: readonly QuarterTurns[] = [0, 1, 2, 3]

// The quarter turns a stored preference names; the preference's schema holds it to 0-3.
export function quarterTurnsOf(turns: number): QuarterTurns {
    return QUARTER_TURNS.find((turn) => turn === turns) ?? 0
}

const LETTERS = 'ABCDEFGHIJKL'

// The board as one view shows it: seen from the near side of the table at `tilt` (1 is straight
// down), turned `quarterTurns` quarter turns. Plan coordinates are in squares from the board's
// near left corner as the first player sees it: x along the columns, y up the rows.
export class BoardView {
    readonly side: number
    readonly rise: number
    readonly flat: boolean
    readonly labels: readonly Label[]

    constructor(
        size: BoardSize,
        readonly tilt: number,
        readonly quarterTurns: QuarterTurns
    ) {
        this.side = squaresPerSide(size)
        this.rise = Math.sqrt(1 - tilt * tilt)
        this.flat = tilt === FLAT
        this.labels = this.makeLabels()
        this.labelledFrame = this.makeFrame(this.labels)
        this.bareFrame = this.makeFrame([])
    }

    private readonly labelledFrame: Box
    private readonly bareFrame: Box

    // The room the board takes on screen, with its coordinate labels or without them: they
    // stand on one side only, so without them the board stands in the middle.
    frame(labelled: boolean): Box {
        return labelled ? this.labelledFrame : this.bareFrame
    }

    // A point of the board's plan on screen, `height` squares above the lagoon's bed.
    at(x: number, y: number, height = 0): Point {
        const [u, w] = this.turn(x, y)
        return { x: u * CELL, y: w * CELL * this.tilt - this.lift(height) }
    }

    centre({ column, row }: Square, height = 0): Point {
        return this.at(column + 0.5, row + 0.5, height)
    }

    // A height in squares, on screen.
    lift(height: number): number {
        return height * CELL * this.rise
    }

    // The four corners of a square inset `inset` squares, `height` above the water, round the
    // square from its plan's near left corner.
    squareCorners({ column, row }: Square, inset: number, height: number): Point[] {
        const a = column + inset
        const b = column + 1 - inset
        const c = row + inset
        const d = row + 1 - inset
        return [
            this.at(a, c, height),
            this.at(b, c, height),
            this.at(b, d, height),
            this.at(a, d, height)
        ]
    }

    // The plan direction that shows on screen as `du` to the right and `dw` towards the viewer.
    planVector(du: number, dw: number): { x: number; y: number } {
        switch (this.quarterTurns) {
            case 0:
                return { x: du, y: -dw }
            case 1:
                return { x: dw, y: du }
            case 2:
                return { x: -du, y: dw }
            case 3:
                return { x: -dw, y: -du }
        }
    }

    // Nearer the viewer sorts later; ties go left to right.
    depthOf(square: Square): number {
        const p = this.centre(square)
        return p.y * 1000 + p.x
    }

    private turn(x: number, y: number): [number, number] {
        const n = this.side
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

    // Letters at one end of the columns and numbers at one end of the rows, to spare room: at
    // whichever end lies nearest you, or on your left once the board is turned a quarter.
    private makeLabels(): Label[] {
        const n = this.side
        const r = RIM_WIDTH
        // How far a step along the plan goes down the screen and to the left.
        const towards = (dx: number, dy: number) => {
            const from = this.at(0, 0)
            const to = this.at(dx, dy)
            return to.y - from.y + from.x - to.x
        }
        const columnEnd = towards(0, -1) > towards(0, 1) ? -1 : 1
        const rowEnd = towards(-1, 0) > towards(1, 0) ? -1 : 1
        const labels: Label[] = []
        for (let i = 0; i < n; i += 1) {
            labels.push(
                this.label(`c-${i}`, LETTERS[i], i + 0.5, columnEnd < 0 ? -r : n + r, 0, columnEnd),
                this.label(`r-${i}`, `${i + 1}`, rowEnd < 0 ? -r : n + r, i + 0.5, rowEnd, 0)
            )
        }
        return labels
    }

    // A label beyond the rim's outer edge at (x, y), in plan direction (dx, dy): LABEL_GAP out
    // on screen from the board's outline there, the foot of its face on the near side and the
    // coping's top elsewhere, so a row's numbers stand level with its tiles' tops; pushed out
    // by half its own size so its nearest edge keeps the gap.
    private label(key: string, text: string, x: number, y: number, dx: number, dy: number): Label {
        const flat = this.at(x, y)
        const out = this.at(x + dx, y + dy)
        const ux = (out.x - flat.x) / Math.hypot(out.x - flat.x, out.y - flat.y)
        const uy = (out.y - flat.y) / Math.hypot(out.x - flat.x, out.y - flat.y)
        const edge = this.at(x, y, uy > 1e-6 ? -BASE_DEPTH : RIM_HEIGHT)
        const reach =
            LABEL_GAP +
            Math.abs(ux) * text.length * LABEL_SIZE * 0.3 +
            Math.abs(uy) * LABEL_SIZE * 0.36
        return { key, text, at: { x: edge.x + ux * reach, y: edge.y + uy * reach } }
    }

    private makeFrame(labels: readonly Label[]): Box {
        const n = this.side
        const r = RIM_WIDTH
        const corners = [
            this.at(-r, -r),
            this.at(n + r, -r),
            this.at(n + r, n + r),
            this.at(-r, n + r)
        ]
        const points: Point[] = [
            ...corners,
            ...corners.map((corner) => ({ x: corner.x, y: corner.y - this.lift(RIM_HEIGHT) })),
            // A bridge over the far row reaches this high.
            ...corners.map((corner) => ({ x: corner.x, y: corner.y - this.lift(BRIDGE_TOP) })),
            ...labels.flatMap(({ at, text }) => [
                { x: at.x - text.length * LABEL_SIZE * 0.32, y: at.y - LABEL_SIZE * 0.5 },
                { x: at.x + text.length * LABEL_SIZE * 0.32, y: at.y + LABEL_SIZE * 0.5 }
            ])
        ]
        const xs = points.map((p) => p.x)
        const ys = points.map((p) => p.y)
        const left = Math.min(...xs) - MARGIN
        const top = Math.min(...ys) - MARGIN
        return {
            x: left,
            y: top,
            width: Math.max(...xs) + MARGIN - left,
            height: Math.max(...ys) + MARGIN + CONTROLS_ROOM - top
        }
    }
}

export function viewBoxOf({ x, y, width, height }: Box): string {
    return `${round(x)} ${round(y)} ${round(width)} ${round(height)}`
}

export function round(value: number): number {
    return Math.round(value * 100) / 100
}

export function pathOf(points: readonly Point[]): string {
    return `M${points.map((p) => `${round(p.x)} ${round(p.y)}`).join(' L')} Z`
}

const VIEWS = new Map<string, BoardView>()

export function boardView(size: BoardSize, flat: boolean, quarterTurns: QuarterTurns): BoardView {
    const key = `${size}-${flat}-${quarterTurns}`
    let view = VIEWS.get(key)
    if (view === undefined) {
        view = new BoardView(size, flat ? FLAT : TILT, quarterTurns)
        VIEWS.set(key, view)
    }
    return view
}
