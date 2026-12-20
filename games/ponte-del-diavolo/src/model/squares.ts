import { assertExists } from '@tabletop/common'
import { BoardSize, squaresPerSide } from './boardSize.js'

// A square of the board: its column from the left edge and its row up from the near edge, both
// from 0.
export type Square = { column: number; row: number }

const LETTERS = 'ABCDEFGHIJKL'

// Squares are named as BoardSpace names them: the column's letter, A at the left, then the row's
// number, 1 nearest the first player. A1 is the near left corner.
export function squareName({ column, row }: Square): string {
    return `${LETTERS[column]}${row + 1}`
}

// The squares a board holds and which touch which. Rule checks work on each square's index,
// `column + row * side`, so they can keep what lies on the board in plain arrays.
export type BoardGrid = {
    readonly size: BoardSize
    readonly side: number
    readonly squares: readonly string[]
    isSquare(name: string): boolean
    indexOf(name: string): number
    squareOf(name: string): Square
    // The squares sharing a side with the square at `index`.
    sideNeighbors(index: number): readonly number[]
    // The squares meeting the square at `index` only at a corner.
    cornerNeighbors(index: number): readonly number[]
}

const SIDES = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1]
] as const
const CORNERS = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1]
] as const

function makeGrid(size: BoardSize): BoardGrid {
    const side = squaresPerSide(size)
    const all: Square[] = Array.from({ length: side * side }, (_, index) => ({
        column: index % side,
        row: Math.floor(index / side)
    }))
    const names = all.map(squareName)
    const byName = new Map(names.map((name, index) => [name, index]))
    const around = (steps: readonly (readonly [number, number])[]) =>
        all.map(({ column, row }) =>
            steps
                .map(([dc, dr]) => ({ column: column + dc, row: row + dr }))
                .filter((at) => at.column >= 0 && at.row >= 0 && at.column < side && at.row < side)
                .map((at) => at.column + at.row * side)
        )
    const sides = around(SIDES)
    const corners = around(CORNERS)
    const indexOf = (name: string) => {
        const index = byName.get(name)
        assertExists(index, `No square ${name}`)
        return index
    }
    return {
        size,
        side,
        squares: names,
        isSquare: (name) => byName.has(name),
        indexOf,
        squareOf: (name) => all[indexOf(name)],
        sideNeighbors: (index) => sides[index],
        cornerNeighbors: (index) => corners[index]
    }
}

const GRIDS = new Map(Object.values(BoardSize).map((size) => [size, makeGrid(size)]))

export function gridOf(size: BoardSize): BoardGrid {
    const grid = GRIDS.get(size)
    assertExists(grid, `No board ${size}`)
    return grid
}

// The most squares any board holds, and so the most tiles.
export const MOST_SQUARES = Math.max(...[...GRIDS.values()].map((grid) => grid.squares.length))
