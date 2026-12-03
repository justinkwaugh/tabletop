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
// The tallest a bridge reaches above the water.
export const BRIDGE_TOP = 0.95

// Coordinate labels: their size in board units, and their gap from the rim.
export const LABEL_SIZE = 15
const LABEL_GAP = 0.32
// Room round everything.
const MARGIN = 6

export type Point = { x: number; y: number }
export type Box = { x: number; y: number; width: number; height: number }
export type Label = { key: string; text: string; at: Point }

export type QuarterTurns = 0 | 1 | 2 | 3

const LETTERS = 'ABCDEFGHIJKL'

// The board as one view shows it: seen from the near side of the table at `tilt` (1 is straight
// down), turned `quarterTurns` quarter turns. Plan coordinates are in squares from the board's
// near left corner as the first player sees it: x along the columns, y up the rows.
export class BoardView {
    readonly side: number
    readonly rise: number
    readonly flat: boolean
    readonly frame: Box
    readonly viewBox: string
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
        this.frame = this.makeFrame()
        this.viewBox = `${round(this.frame.x)} ${round(this.frame.y)} ${round(this.frame.width)} ${round(this.frame.height)}`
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

    // Letters at both ends of each column, numbers at both ends of each row, beyond the rim.
    private makeLabels(): Label[] {
        const n = this.side
        const reach = RIM_WIDTH + LABEL_GAP
        const labels: Label[] = []
        for (let i = 0; i < n; i += 1) {
            const letter = LETTERS[i]
            const number = `${i + 1}`
            labels.push(
                this.label(`c-near-${i}`, letter, i + 0.5, -reach, 0, -1),
                this.label(`c-far-${i}`, letter, i + 0.5, n + reach, 0, 1),
                this.label(`r-left-${i}`, number, -reach, i + 0.5, -1, 0),
                this.label(`r-right-${i}`, number, n + reach, i + 0.5, 1, 0)
            )
        }
        return labels
    }

    // A label beyond the rim in plan direction (dx, dy), pushed out by half its own size on
    // screen so its nearest edge keeps the gap.
    private label(key: string, text: string, x: number, y: number, dx: number, dy: number): Label {
        const base = this.at(x, y)
        const out = this.at(x + dx, y + dy)
        const ux = out.x - base.x
        const uy = out.y - base.y
        const length = Math.hypot(ux, uy)
        const half =
            Math.abs(ux / length) * text.length * LABEL_SIZE * 0.3 +
            Math.abs(uy / length) * LABEL_SIZE * 0.36
        return {
            key,
            text,
            at: { x: base.x + (ux / length) * half, y: base.y + (uy / length) * half }
        }
    }

    private makeFrame(): Box {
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
            ...this.labels.flatMap(({ at, text }) => [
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
            height: Math.max(...ys) + MARGIN - top
        }
    }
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

export function quarterTurnsOf(quarterTurn: boolean, farSide: boolean): QuarterTurns {
    if (quarterTurn) return farSide ? 3 : 1
    return farSide ? 2 : 0
}
