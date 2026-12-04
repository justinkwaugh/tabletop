import type { OffsetCoordinates, Point } from '@tabletop/common'
import { spaceName } from '@tabletop/tak'

// Board units: a cell is 100 across. Everything a piece's look was rendered with (its size and
// thickness) uses the same units: scripts/looks/pieceLight.mjs.
export const CELL = 100
// The board runs this far past the grid on each side.
export const BOARD_MARGIN = 40
// Played on the points, the board runs this far past its outer lines: a square stone on an outer
// point reaches where the edge's bevel begins (scripts/looks/boardLight.mjs BOARD.pointsMargin).
export const POINTS_MARGIN = 46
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
export const CAPSTONE_HEIGHT = 68 * PIECE_SCALE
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

// Coordinate labels show at this many pixels on screen, within a range of board units: a board
// shown small on a phone gets labels larger on the board, so they stay readable.
const LABEL_PIXELS = 11
const LABEL_FONT = { min: 16, max: 30 }

export function labelFontSize(viewScale: number): number {
    const wanted = LABEL_PIXELS / Math.max(viewScale, 0.01)
    return Math.min(LABEL_FONT.max, Math.max(LABEL_FONT.min, wanted))
}

// Beyond the board's edge on screen, to the centre of a coordinate label, with room for the
// largest label.
const LABEL_GAP = 30
const LABEL_HALF = { x: 16, y: 15 }
const FRAME_MARGIN = 12
// The board's shadow falls away from the lamp at the near left, onto the table at its right.
const SHADOW_ROOM = 28
// Room below the bottom labels for the zoom controls in the bottom-left corner.
const CONTROLS_ROOM = 34
// The frame keeps room above the far row for a stack this many stones tall with a capstone on top.
// A taller stack that would stand out of it raises the frame (`raiseFor`), and the board shrinks
// to keep it in view.
export const FRAMED_STONES = 3
// How far a piece's top reaches past its centre, toward the far side of the board: a stone's
// top face (a wall's turned edge reaches about as far), and a capstone's narrow head.
export const TOP_REACH = { stone: (CELL * PIECE_SIZE) / 2, capstone: 6 }

export type Frame = { x: number; y: number; width: number; height: number }

export type Label = { key: string; text: string; at: Point }

// Where everything on the board is drawn, in board units. The board is seen from the near side of
// the table (`tilt` < 1) or straight down, turned a number of quarter turns anticlockwise seen
// from above, and seen from the near side it may be turned a further eighth (`diagonal`), corner
// on. Played on the points (`points`), the stones stand where the lines of a board a square
// smaller cross: the same places, 100 apart, with the board's edge a square nearer. Every
// position on screen goes through here.
export class BoardView {
    readonly rise: number
    // Half the board's width, and half its grid's: its squares', or on the points, the lines'.
    readonly half: number
    readonly gridHalf: number
    readonly labels: Label[]
    readonly frame: Frame
    // How far the board is turned on the table, anticlockwise seen from above, in radians.
    readonly angle: number
    // How far the turned board reaches across and up the table, for each unit of its half width.
    private readonly reach: number

    constructor(
        readonly size: number,
        readonly tilt: number,
        readonly turns: number,
        readonly diagonal: boolean,
        labelled: boolean,
        readonly points = false
    ) {
        this.rise = tilt < 1 ? Math.sqrt(1 - tilt ** 2) : FLAT_RISE
        this.gridHalf = ((points ? size - 1 : size) * CELL) / 2
        this.half = this.gridHalf + (points ? POINTS_MARGIN : BOARD_MARGIN)
        this.angle = (turns * Math.PI) / 2 + (diagonal ? Math.PI / 4 : 0)
        this.reach = diagonal ? Math.SQRT2 : 1
        this.labels = labelled ? (diagonal ? this.makeDiagonalLabels() : this.makeLabels()) : []

        const half = this.half * this.reach
        const near = half * tilt + BOARD_THICKNESS * this.rise
        const farRow = -((this.size - 1) / 2) * CELL * this.reach * tilt
        const tallest =
            farRow -
            this.height(FRAMED_STONES * STACK_STEP + CAPSTONE_HEIGHT) -
            TOP_REACH.capstone * tilt -
            FRAME_MARGIN
        const top = Math.min(-half * tilt - FRAME_MARGIN, tallest)
        // Corner on, the labels run down both near edges, out past the corners on either side.
        const labelRoom = labelled
            ? (diagonal ? LABEL_GAP * Math.SQRT1_2 : LABEL_GAP) + LABEL_HALF.x
            : 0
        const left = -half - labelRoom - FRAME_MARGIN
        const right = half + Math.max(SHADOW_ROOM, diagonal ? labelRoom : 0)
        const bottom = near + (labelled ? LABEL_GAP + LABEL_HALF.y : 0) + FRAME_MARGIN
        this.frame = {
            x: left,
            y: top,
            width: right - left,
            height: bottom - top + CONTROLS_ROOM
        }
    }

    get turned(): boolean {
        return this.turns % 4 !== 0 || this.diagonal
    }

    // A space's centre on the board's plane, x right and y away from the viewer, after the turn.
    plan(coords: OffsetCoordinates): Point {
        return this.planAt(coords, 0, 0)
    }

    // A point `dx` along the space's row and `dy` up its column from its centre, on the board's
    // plane after the turn.
    planAt(coords: OffsetCoordinates, dx: number, dy: number): Point {
        const x = (coords.col - (this.size - 1) / 2) * CELL + dx
        const y = (coords.row - (this.size - 1) / 2) * CELL + dy
        return this.turn({ x, y })
    }

    // A point given on the board as it lies square to the table, after the turn.
    turn(point: Point): Point {
        const quartered = rotate(point, this.turns)
        if (!this.diagonal) return quartered
        return {
            x: (quartered.x - quartered.y) * Math.SQRT1_2,
            y: (quartered.x + quartered.y) * Math.SQRT1_2
        }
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

    // Corner on, each line is named past its near end, along the line, beyond the board's edge.
    private makeDiagonalLabels(): Label[] {
        const offsets = Array.from(
            { length: this.size },
            (_, index) => (index - (this.size - 1) / 2) * CELL
        )
        const out = this.half + LABEL_GAP
        const at = (point: Point) => {
            const shown = this.project(this.turn(point))
            return { x: shown.x, y: shown.y + BOARD_THICKNESS * this.rise }
        }
        const nearer = (a: Point, b: Point) => (this.turn(a).y < this.turn(b).y ? a : b)
        const columns = offsets.map((x, index) => ({
            key: `c${index}`,
            text: spaceName({ col: index, row: 0 })[0],
            at: at(nearer({ x, y: -out }, { x, y: out }))
        }))
        const rows = offsets.map((y, index) => ({
            key: `r${index}`,
            text: spaceName({ col: 0, row: index }).slice(1),
            at: at(nearer({ x: -out, y }, { x: out, y }))
        }))
        return [...columns, ...rows]
    }

    // What the board covers on screen, round its top, its near edges and its labels: the view
    // toggles keep clear of it.
    outline(): Point[] {
        const drop = BOARD_THICKNESS * this.rise
        const signs = [-1, 1]
        const corners = signs.flatMap((sx) =>
            signs.map((sy) => this.project(this.turn({ x: sx * this.half, y: sy * this.half })))
        )
        const edges = corners.flatMap((corner) => [corner, { x: corner.x, y: corner.y + drop }])
        const labels = this.labels.flatMap(({ at }) =>
            signs.flatMap((sx) =>
                signs.map((sy) => ({ x: at.x + sx * LABEL_HALF.x, y: at.y + sy * LABEL_HALF.y }))
            )
        )
        return convexHull([...edges, ...labels])
    }

    // How far the frame must rise to keep in view `tops`, the highest point on screen of each piece
    // drawn or in flight.
    raiseFor(tops: Iterable<number>): number {
        let top = this.frame.y
        for (const y of tops) top = Math.min(top, y - FRAME_MARGIN)
        return this.frame.y - top
    }

    // The frame raised by `raise`, of which only `grow` makes it taller: the rest slides the
    // board down, its near edge passing under what lies below the frame.
    raised(raise: number, grow = raise): Frame {
        return { ...this.frame, y: this.frame.y - raise, height: this.frame.height + grow }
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

// Seen straight down, the board always lies square: `diagonal` turns only the view from the side.
export function viewFor(
    size: number,
    flat: boolean,
    turns: number,
    diagonal: boolean,
    labelled: boolean,
    points = false
): BoardView {
    const corner = diagonal && !flat
    const key = `${size}-${flat}-${turns}-${corner}-${labelled}-${points}`
    let view = VIEWS.get(key)
    if (view === undefined) {
        view = new BoardView(size, flat ? 1 : TILT, turns, corner, labelled, points)
        VIEWS.set(key, view)
    }
    return view
}

// The convex hull of a handful of points on screen, in order round it.
export function convexHull(points: readonly Point[]): Point[] {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
    const cross = (o: Point, a: Point, b: Point) =>
        (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
    const half = (from: Point[]) => {
        const chain: Point[] = []
        for (const point of from) {
            while (
                chain.length >= 2 &&
                cross(chain[chain.length - 2], chain[chain.length - 1], point) <= 0
            ) {
                chain.pop()
            }
            chain.push(point)
        }
        chain.pop()
        return chain
    }
    return [...half(sorted), ...half(sorted.reverse())]
}
