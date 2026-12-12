import { Color } from '@tabletop/common'
import * as Type from 'typebox'

export enum Layout {
    Classic = 'Classic',
    Labyrinth = 'Labyrinth',
    MoonLabyrinth = 'MoonLabyrinth',
    Hex = 'Hex'
}

export enum CellShape {
    Square = 'Square',
    Hex = 'Hex'
}

// A cell is numbered row by row from A1: column + size × row, both from 0.
export type Cell = Type.Static<typeof Cell>
export const Cell = Type.Integer({ minimum: 0, maximum: 48 })

// The light side moves first and starts on the near row; the dark side starts on the far row.
export type Side = Type.Static<typeof Side>
export const Side = Type.Union([Type.Literal(Color.White), Type.Literal(Color.Black)])

export const SIDES = [Color.White, Color.Black] as const

// A cell's place on the board's plan, in cell widths from the valley: x to the right and y away
// from the light side.
export type Point = { x: number; y: number }

type Step = readonly [number, number]

// Along the rows and files, and both diagonals, round from the right.
const QUEEN_STEPS: readonly Step[] = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1]
]

// King's Valley Hex is a rhombus of hexagons, five to a side, each row set half a cell to the
// left of the one below. A cell touches two cells in the row above and two below, so of the
// square board's diagonals only one runs straight across hexes.
const HEX_STEPS: readonly Step[] = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 0],
    [-1, -1],
    [0, -1]
]

const ORTHOGONAL_STEPS: readonly Step[] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1]
]

const LETTERS = 'ABCDEFG'

export class Geometry {
    readonly cells: readonly Point[]
    readonly valley: Cell
    // Pillar stones fixed to the board, which no piece may enter.
    readonly fixedPillars: ReadonlySet<Cell>
    // Each side's first row, its king's cell in the middle.
    readonly homes: Record<Side, readonly Cell[]>

    constructor(
        readonly layout: Layout,
        readonly shape: CellShape,
        readonly size: number,
        private readonly ways: readonly Step[],
        fixedPillars: readonly string[] = []
    ) {
        const middle = (size - 1) / 2
        this.cells = Array.from({ length: size * size }, (_, cell) => {
            const column = (cell % size) - middle
            const row = Math.floor(cell / size) - middle
            return shape === CellShape.Hex
                ? { x: column - row / 2, y: (row * Math.sqrt(3)) / 2 }
                : { x: column, y: row }
        })
        this.valley = (size * size - 1) / 2
        this.fixedPillars = new Set(fixedPillars.map((name) => this.cellNamed(name)))
        const row = (index: number) =>
            Array.from({ length: size }, (_, column) => column + index * size)
        this.homes = { [Color.White]: row(0), [Color.Black]: row(size - 1) }
    }

    // The ways a piece slides: eight on a square board, six on the hex board.
    get directions(): number {
        return this.ways.length
    }

    neighbor(cell: Cell, direction: number): Cell | undefined {
        return this.stepped(cell, this.ways[direction])
    }

    // The cells a pillar stone may be pushed to: a step along a row or file.
    orthogonalNeighbors(cell: Cell): Cell[] {
        return ORTHOGONAL_STEPS.map((step) => this.stepped(cell, step)).filter(
            (next) => next !== undefined
        )
    }

    columnOf(cell: Cell): number {
        return cell % this.size
    }

    rowOf(cell: Cell): number {
        return Math.floor(cell / this.size)
    }

    name(cell: Cell): string {
        return `${LETTERS[this.columnOf(cell)]}${this.rowOf(cell) + 1}`
    }

    cellNamed(name: string): Cell {
        const column = LETTERS.indexOf(name[0])
        const row = Number(name.slice(1)) - 1
        const cell = column + row * this.size
        if (column < 0 || row < 0 || column >= this.size || row >= this.size) {
            throw Error(`${name} is not a cell of the ${this.layout} board`)
        }
        return cell
    }

    // The fewest single steps from one cell to another, a step being one of the ways a piece
    // slides.
    steps(from: Cell, to: Cell): number {
        const dc = this.columnOf(to) - this.columnOf(from)
        const dr = this.rowOf(to) - this.rowOf(from)
        if (this.shape === CellShape.Square) return Math.max(Math.abs(dc), Math.abs(dr))
        return (Math.abs(dc) + Math.abs(dr) + Math.abs(dc - dr)) / 2
    }

    isCell(value: number): value is Cell {
        return Number.isInteger(value) && value >= 0 && value < this.cells.length
    }

    private stepped(cell: Cell, [dx, dy]: Step): Cell | undefined {
        const column = this.columnOf(cell) + dx
        const row = this.rowOf(cell) + dy
        if (column < 0 || column >= this.size || row < 0 || row >= this.size) return undefined
        return column + row * this.size
    }
}

const GEOMETRIES: Record<Layout, Geometry> = {
    [Layout.Classic]: new Geometry(Layout.Classic, CellShape.Square, 5, QUEEN_STEPS),
    // The four pillar stones of King's Valley Labyrinth (2014), on the marks of Logy Games' board.
    [Layout.Labyrinth]: new Geometry(Layout.Labyrinth, CellShape.Square, 7, QUEEN_STEPS, [
        'B3',
        'F3',
        'B5',
        'F5'
    ]),
    // The Moon Labyrinth's pillar stones move, so they are pieces of the game (`board.pillars`).
    [Layout.MoonLabyrinth]: new Geometry(Layout.MoonLabyrinth, CellShape.Square, 7, QUEEN_STEPS),
    [Layout.Hex]: new Geometry(Layout.Hex, CellShape.Hex, 5, HEX_STEPS)
}

export function geometryOf(layout: Layout): Geometry {
    return GEOMETRIES[layout]
}

// Where the Moon Labyrinth's pillar stones start, as Logy Games' 2024 edition sets them.
export const MOON_PILLAR_STARTS: readonly string[] = ['B2', 'F2', 'B6', 'F6']
export const MOON_TOKENS = 3
