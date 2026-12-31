import * as Type from 'typebox'

export enum PyramidSize {
    Small = 1,
    Medium = 2,
    Large = 3
}

export const PYRAMID_SIZES = [PyramidSize.Small, PyramidSize.Medium, PyramidSize.Large] as const

// Which way a pyramid points: straight up, or lying towards one of the four sides of the table.
// North is up the board (towards smaller y).
export enum Facing {
    Up = 'up',
    North = 'north',
    East = 'east',
    South = 'south',
    West = 'west'
}

export type Direction = Exclude<Facing, Facing.Up>

export const FACINGS = [Facing.Up, Facing.North, Facing.East, Facing.South, Facing.West] as const
export const DIRECTIONS = [Facing.North, Facing.East, Facing.South, Facing.West] as const

export function isDirection(facing: Facing): facing is Direction {
    return facing !== Facing.Up
}

export function pips(size: PyramidSize): number {
    return size
}

export function sizeName(size: PyramidSize): string {
    return size === PyramidSize.Small ? 'small' : size === PyramidSize.Medium ? 'medium' : 'large'
}

// The size a pyramid becomes when it grows (+1) or shrinks (-1), if there is one.
export function resized(size: PyramidSize, change: number): PyramidSize | undefined {
    return PYRAMID_SIZES.find((candidate) => candidate === size + change)
}

// The pyramids a title gives each colour: as many of each size, for up to so many colours. A
// pyramid's id says its colour and size: ids run by colour, then size, then one of each size.
export class PyramidStock {
    readonly pieceCount: number
    readonly perFaction: number
    readonly pieceId: Type.TInteger
    readonly factionId: Type.TInteger

    constructor(
        readonly perSize: number,
        readonly maxFactions: number
    ) {
        this.perFaction = perSize * PYRAMID_SIZES.length
        this.pieceCount = this.perFaction * maxFactions
        this.pieceId = Type.Integer({ minimum: 0, maximum: this.pieceCount - 1 })
        this.factionId = Type.Integer({ minimum: 0, maximum: maxFactions - 1 })
    }

    isPieceId(value: number): boolean {
        return Number.isInteger(value) && value >= 0 && value < this.pieceCount
    }

    factionOf(pieceId: number): number {
        return Math.floor(pieceId / this.perFaction)
    }

    sizeOf(pieceId: number): PyramidSize {
        const index = Math.floor((pieceId % this.perFaction) / this.perSize)
        const size = PYRAMID_SIZES[index]
        if (size === undefined) throw Error(`Piece ${pieceId} has no size`)
        return size
    }

    piecesOf(factionId: number, size: PyramidSize): number[] {
        const first = factionId * this.perFaction + (size - 1) * this.perSize
        return Array.from({ length: this.perSize }, (_, index) => first + index)
    }

    allPiecesOf(factionId: number): number[] {
        return PYRAMID_SIZES.flatMap((size) => this.piecesOf(factionId, size))
    }
}
