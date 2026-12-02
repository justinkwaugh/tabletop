import type { OffsetCoordinates, Point } from '@tabletop/common'
import { spaceName } from '@tabletop/tak'

// Board units: a cell is 100 across. Everything a piece's look was rendered with (its size and
// thickness) uses the same units: scripts/looks/pieceLight.mjs.
export const CELL = 100
// The board runs this far past the grid on each side.
export const BOARD_MARGIN = 40
export const BOARD_THICKNESS = 26
// The bloodwood diamonds at the grid's corners, centre to tip.
export const DIAMOND = 13
// How wide a round stone is drawn, as a fraction of a square. The looks are rendered with a round
// stone 0.62 across (scripts/looks/pieceLight.mjs); every piece is drawn scaled from that.
export const PIECE_SIZE = 0.75
export const PIECE_SCALE = PIECE_SIZE / 0.62
// A flat stone's thickness, and how far each stone in a stack sits above the one below.
export const STONE_THICKNESS = 18.6 * PIECE_SCALE
export const STACK_STEP = 19.8 * PIECE_SCALE
// How tall a standing stone or capstone is.
export const WALL_HEIGHT = 50 * PIECE_SCALE
export const CAPSTONE_HEIGHT = 60 * PIECE_SCALE
// The lamp shines from the near left (scripts/looks/pieceLight.mjs LIGHT), so a piece's shadow on
// the board shifts this far right and away from the viewer for each unit it stands above it.
export const SHADOW_SHIFT = { x: 0.5 / 0.78, y: 0.38 / 0.78 }
// How dark a stack's shadow is: its stones' solid shadows drawn together, faded as one.
export const SHADOW_OPACITY = 0.2

// The house angle, shared with the GIPF project titles.
export const TILT = 0.75
// Seen straight down, each stone in a stack shows a little lower than the one on it, so every
// layer's edge shows.
export const FLAT_RISE = 0.3

// Beyond the board's edge on screen, to the centre of a coordinate label.
const LABEL_GAP = 20
const LABEL_HALF = { x: 9, y: 10 }
const FRAME_MARGIN = 12
// The board's shadow falls away from the lamp at the near left, onto the table at its right.
const SHADOW_ROOM = 28
// Room below the bottom labels for the zoom controls in the bottom-left corner.
const CONTROLS_ROOM = 34
// The frame keeps room above the far row for a stack this many stones tall with a capstone on top.
export const FRAMED_STONES = 8

export type Label = { key: string; text: string; at: Point }

// Where everything on the board is drawn, in board units. The board is seen from the near side of
// the table (`tilt` < 1) or straight down, turned a number of quarter turns anticlockwise seen
// from above. Every position on screen goes through here.
export class BoardView {
    readonly rise: number
    readonly half: number
    readonly gridHalf: number
    readonly labels: Label[]
    readonly frame: { x: number; y: number; width: number; height: number }

    constructor(
        readonly size: number,
        readonly tilt: number,
        readonly turns: number,
        labelled: boolean
    ) {
        this.rise = tilt < 1 ? Math.sqrt(1 - tilt ** 2) : FLAT_RISE
        this.gridHalf = (size * CELL) / 2
        this.half = this.gridHalf + BOARD_MARGIN
        this.labels = labelled ? this.makeLabels() : []

        const near = this.half * tilt + BOARD_THICKNESS * this.rise
        const farRow = -(this.gridHalf - CELL / 2) * tilt
        const tallest =
            farRow - this.height(FRAMED_STONES * STACK_STEP + CAPSTONE_HEIGHT) - FRAME_MARGIN
        const top = Math.min(-this.half * tilt - FRAME_MARGIN, tallest)
        const labelRoom = labelled ? LABEL_GAP + LABEL_HALF.x : 0
        const left = -this.half - labelRoom - FRAME_MARGIN
        const right = this.half + SHADOW_ROOM
        const bottom = near + (labelled ? LABEL_GAP + LABEL_HALF.y : 0) + FRAME_MARGIN
        this.frame = {
            x: left,
            y: top,
            width: right - left,
            height: bottom - top + CONTROLS_ROOM
        }
    }

    get turned(): boolean {
        return this.turns % 4 !== 0
    }

    // A space's centre on the board's plane, x right and y away from the viewer, after the turn.
    plan(coords: OffsetCoordinates): Point {
        const x = (coords.col - (this.size - 1) / 2) * CELL
        const y = (coords.row - (this.size - 1) / 2) * CELL
        return rotate({ x, y }, this.turns)
    }

    // A point on the board's plane, on screen.
    project(point: Point): Point {
        return { x: point.x, y: -point.y * this.tilt }
    }

    center(coords: OffsetCoordinates): Point {
        return this.project(this.plan(coords))
    }

    // How far up the screen a height above the board shows.
    height(height: number): number {
        return height * this.rise
    }

    // The space at a plan position after the turn, if any: for labels along the edges.
    private coordsAt(x: number, y: number): OffsetCoordinates {
        const unturned = rotate({ x, y }, -this.turns)
        return {
            col: Math.round(unturned.x / CELL + (this.size - 1) / 2),
            row: Math.round(unturned.y / CELL + (this.size - 1) / 2)
        }
    }

    // Each line up the screen is named below the board, and each line across beside it on the
    // left: by the letter of a column or the number of a row, whichever the turn leaves there.
    private makeLabels(): Label[] {
        const offsets = Array.from(
            { length: this.size },
            (_, index) => (index - (this.size - 1) / 2) * CELL
        )
        const nearY = this.half * this.tilt + BOARD_THICKNESS * this.rise + LABEL_GAP
        const bottom = offsets.map((x) => {
            const a = this.coordsAt(x, offsets[0])
            const b = this.coordsAt(x, offsets[1])
            return { key: `x${x}`, text: lineName(a, b), at: { x, y: nearY } }
        })
        const left = offsets.map((y) => {
            const a = this.coordsAt(offsets[0], y)
            const b = this.coordsAt(offsets[1], y)
            return {
                key: `y${y}`,
                text: lineName(a, b),
                at: { x: -this.half - LABEL_GAP, y: -y * this.tilt }
            }
        })
        return [...bottom, ...left]
    }

    get viewBox(): string {
        const { x, y, width, height } = this.frame
        return `${x} ${y} ${width} ${height}`
    }
}

// The name of the line through two neighbouring spaces: the column's letter or the row's number.
function lineName(a: OffsetCoordinates, b: OffsetCoordinates): string {
    const name = spaceName(a)
    return a.col === b.col ? name[0] : name.slice(1)
}

function rotate(point: Point, turns: number): Point {
    const quarter = ((turns % 4) + 4) % 4
    switch (quarter) {
        case 1:
            return { x: -point.y, y: point.x }
        case 2:
            return { x: -point.x, y: -point.y }
        case 3:
            return { x: point.y, y: -point.x }
        default:
            return { x: point.x, y: point.y }
    }
}

const VIEWS = new Map<string, BoardView>()

export function viewFor(size: number, flat: boolean, turns: number, labelled: boolean): BoardView {
    const key = `${size}-${flat}-${turns}-${labelled}`
    let view = VIEWS.get(key)
    if (view === undefined) {
        view = new BoardView(size, flat ? 1 : TILT, turns, labelled)
        VIEWS.set(key, view)
    }
    return view
}
