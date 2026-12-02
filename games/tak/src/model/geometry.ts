import * as Type from 'typebox'
import type { OffsetCoordinates } from '@tabletop/common'

// Tak is played here on 5×5, 6×6 or 7×7 boards. Columns run left to right and rows bottom to top
// from the first player's side, as in Portable Tak Notation.
export type BoardSize = Type.Static<typeof BoardSize>
export const BoardSize = Type.Union([Type.Literal(5), Type.Literal(6), Type.Literal(7)])

export const BOARD_SIZES: readonly BoardSize[] = [5, 6, 7]

// PTN's direction marks: + up the board, - down, < left, > right.
export enum Direction {
    Up = '+',
    Down = '-',
    Left = '<',
    Right = '>'
}

export const DIRECTIONS: readonly Direction[] = [
    Direction.Up,
    Direction.Right,
    Direction.Down,
    Direction.Left
]

const STEPS: Record<Direction, OffsetCoordinates> = {
    [Direction.Up]: { col: 0, row: 1 },
    [Direction.Down]: { col: 0, row: -1 },
    [Direction.Left]: { col: -1, row: 0 },
    [Direction.Right]: { col: 1, row: 0 }
}

export function isDirection(value: string): value is Direction {
    return DIRECTIONS.some((direction) => direction === value)
}

// Submitted coordinates can be any number, and fractions pass a bounds test.
export function isSpace(size: number, coords: OffsetCoordinates): boolean {
    return (
        Number.isInteger(coords.col) &&
        Number.isInteger(coords.row) &&
        coords.col >= 0 &&
        coords.row >= 0 &&
        coords.col < size &&
        coords.row < size
    )
}

const spacesBySize = new Map<number, readonly OffsetCoordinates[]>()

export function spacesOf(size: number): readonly OffsetCoordinates[] {
    let spaces = spacesBySize.get(size)
    if (spaces === undefined) {
        spaces = Array.from({ length: size * size }, (_, index) => ({
            col: index % size,
            row: Math.floor(index / size)
        }))
        spacesBySize.set(size, spaces)
    }
    return spaces
}

export function spaceKey(size: number, coords: OffsetCoordinates): number {
    return coords.row * size + coords.col
}

export function stepFrom(
    from: OffsetCoordinates,
    direction: Direction,
    distance = 1
): OffsetCoordinates {
    const step = STEPS[direction]
    return { col: from.col + step.col * distance, row: from.row + step.row * distance }
}

export function neighborsOf(size: number, coords: OffsetCoordinates): OffsetCoordinates[] {
    return DIRECTIONS.map((direction) => stepFrom(coords, direction)).filter((neighbor) =>
        isSpace(size, neighbor)
    )
}

// The direction from one space to another on its row or column, if any.
export function directionBetween(
    from: OffsetCoordinates,
    to: OffsetCoordinates
): Direction | undefined {
    if (from.col === to.col && to.row > from.row) return Direction.Up
    if (from.col === to.col && to.row < from.row) return Direction.Down
    if (from.row === to.row && to.col > from.col) return Direction.Right
    if (from.row === to.row && to.col < from.col) return Direction.Left
    return undefined
}
