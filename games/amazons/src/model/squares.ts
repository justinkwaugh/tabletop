import * as Type from 'typebox'

export const SIDE = 10
export const SQUARE_COUNT = SIDE * SIDE

// A square is numbered row by row from A1: column + 10 × row, both from 0.
export type Square = Type.Static<typeof Square>
export const Square = Type.Integer({ minimum: 0, maximum: SQUARE_COUNT - 1 })

const LETTERS = 'ABCDEFGHIJ'

export type Step = { dx: number; dy: number }

// The eight ways a queen moves: along the files, the ranks and both diagonals.
export const QUEEN_STEPS: readonly Step[] = [
    { dx: 1, dy: 0 },
    { dx: 1, dy: 1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: -1, dy: -1 },
    { dx: 0, dy: -1 },
    { dx: 1, dy: -1 }
]

export function isSquare(value: number): value is Square {
    return Number.isInteger(value) && value >= 0 && value < SQUARE_COUNT
}

export function columnOf(square: Square): number {
    return square % SIDE
}

export function rowOf(square: Square): number {
    return Math.floor(square / SIDE)
}

export function squareAt(column: number, row: number): Square | undefined {
    if (column < 0 || column >= SIDE || row < 0 || row >= SIDE) return undefined
    return column + row * SIDE
}

export function squareName(square: Square): string {
    return `${LETTERS[columnOf(square)]}${rowOf(square) + 1}`
}

export function columnName(column: number): string {
    return LETTERS[column]
}

export function parseSquare(name: string): Square {
    const match = /^([A-J])(10|[1-9])$/.exec(name)
    if (match === null) throw Error(`${name} is not a square`)
    const square = squareAt(LETTERS.indexOf(match[1]), Number(match[2]) - 1)
    if (square === undefined) throw Error(`${name} is not a square`)
    return square
}

export function stepFrom(square: Square, { dx, dy }: Step): Square | undefined {
    return squareAt(columnOf(square) + dx, rowOf(square) + dy)
}

const NEIGHBORS: readonly (readonly Square[])[] = Array.from(
    { length: SQUARE_COUNT },
    (_, square) =>
        QUEEN_STEPS.flatMap((step) => {
            const next = stepFrom(square, step)
            return next === undefined ? [] : [next]
        })
)

// The squares a king's step away, which is how far a region of the board reaches.
export function neighborsOf(square: Square): readonly Square[] {
    return NEIGHBORS[square]
}

// The step from one square to another along a queen's line, if they share one.
export function queenStepBetween(from: Square, to: Square): Step | undefined {
    const dx = columnOf(to) - columnOf(from)
    const dy = rowOf(to) - rowOf(from)
    if (dx === 0 && dy === 0) return undefined
    if (dx !== 0 && dy !== 0 && Math.abs(dx) !== Math.abs(dy)) return undefined
    return { dx: Math.sign(dx), dy: Math.sign(dy) }
}

// The way an amazon faces: one of QUEEN_STEPS by its place in the list, 0 towards the J file, 2
// towards the tenth rank, and so on round.
export type Facing = Type.Static<typeof Facing>
export const Facing = Type.Integer({ minimum: 0, maximum: 7 })

function facingOf({ dx, dy }: Step): Facing {
    return QUEEN_STEPS.findIndex((step) => step.dx === dx && step.dy === dy)
}

// The way along a queen's line from one square to another.
export function facingAlong(from: Square, to: Square): Facing {
    const step = queenStepBetween(from, to)
    if (step === undefined) throw Error(`${to} is not on a queen's line from ${from}`)
    return facingOf(step)
}

// The way nearest to the middle of the board, which each amazon faces as the game starts.
export function facingInwards(square: Square): Facing {
    const middle = (SIDE - 1) / 2
    const angle = Math.atan2(middle - rowOf(square), middle - columnOf(square))
    return (Math.round(angle / (Math.PI / 4)) + QUEEN_STEPS.length) % QUEEN_STEPS.length
}
