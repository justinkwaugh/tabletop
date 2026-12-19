import { Color } from '@tabletop/common'
import type { BoardSize } from './geometry.js'

export type PieceColor = Color.White | Color.Black

export enum PieceKind {
    Stone = 'stone',
    Capstone = 'capstone'
}

export type PieceSet = { stones: number; capstones: number }

// The rulebook's sets for 5×5 and 6×6; it gives no standard for 7×7, so 7×7 takes the US Tak
// Association's 40 stones and 2 capstones.
export const PIECE_SETS: Record<BoardSize, PieceSet> = {
    5: { stones: 21, capstones: 1 },
    6: { stones: 30, capstones: 1 },
    7: { stones: 40, capstones: 2 }
}

export function setSize(size: BoardSize): number {
    const set = PIECE_SETS[size]
    return set.stones + set.capstones
}

// Piece ids: White's stones, then White's capstones, then Black's stones and capstones. Everything
// that never changes about a piece follows from its id and the board size.
export function pieceColor(size: BoardSize, id: number): PieceColor {
    return id < setSize(size) ? Color.White : Color.Black
}

export function pieceKind(size: BoardSize, id: number): PieceKind {
    return id % setSize(size) < PIECE_SETS[size].stones ? PieceKind.Stone : PieceKind.Capstone
}

export function isCapstone(size: BoardSize, id: number): boolean {
    return pieceKind(size, id) === PieceKind.Capstone
}

export function pieceIdsOf(size: BoardSize, color: PieceColor, kind: PieceKind): number[] {
    const set = PIECE_SETS[size]
    const first =
        (color === Color.White ? 0 : setSize(size)) + (kind === PieceKind.Stone ? 0 : set.stones)
    const count = kind === PieceKind.Stone ? set.stones : set.capstones
    return Array.from({ length: count }, (_, index) => first + index)
}

export function pieceCount(size: BoardSize): number {
    return setSize(size) * 2
}
