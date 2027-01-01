import { Color, type GameAction, type Point } from '@tabletop/common'
import {
    CellShape,
    isMovePiece,
    Lineup,
    type Cell,
    type PieceId,
    type Side
} from '@tabletop/kings-valley'
import type { BoardView } from './view.js'
import { nearestHeading, type PieceSet } from './looks.js'

export type Move = { from: Cell; to: Cell }

export function lastMoves(actions: readonly GameAction[]): ReadonlyMap<PieceId, Move> {
    const moves = new Map<PieceId, Move>()
    for (const action of actions) {
        if (isMovePiece(action) && action.metadata !== undefined) {
            moves.set(action.pieceId, { from: action.metadata.from, to: action.to })
        }
    }
    return moves
}

export function headingOf(view: BoardView, from: Cell, to: Cell): number {
    const way = view.heading(from, to)
    return nearestHeading((Math.atan2(-way.y, way.x) * 180) / Math.PI, view.pieceSet)
}

// Up the files, from the light side's first row towards the dark side's.
export function fileLine(view: BoardView): Point {
    const { valley, size } = view.geometry
    return view.heading(valley, valley + size)
}

// A piece faces the way it last moved. Until then each side faces the other along the board's
// lines: lined up in rows, up the files, each piece at the one opposite; lined up in the hex
// board's corners, along the long line through the valley from one corner to the other.
export function facingOf(
    view: BoardView,
    lineup: Lineup,
    side: Side,
    move: Move | undefined
): number {
    if (move !== undefined) return headingOf(view, move.from, move.to)
    const { valley, size, shape } = view.geometry
    const corners = shape === CellShape.Hex && lineup === Lineup.Corners
    const way = view.heading(valley, valley + size + (corners ? 1 : 0))
    const up = nearestHeading((Math.atan2(-way.y, way.x) * 180) / Math.PI, view.pieceSet)
    return side === Color.White ? up : (up + 180) % 360
}

export type Turn = {
    // Anticlockwise on screen, the shorter way.
    sweep: number
    // `at` is how far round the turn each heading shows, once it is the nearest.
    through: { heading: number; at: number }[]
}

export function turnBetween(from: number, to: number, set: PieceSet): Turn {
    const sweep = ((to - from + 540) % 360) - 180
    const through: Turn['through'] = []
    if (sweep === 0) return { sweep, through }
    for (let step = 1; step <= 24; step++) {
        const at = step / 24
        const heading = nearestHeading(from + sweep * at, set)
        if (heading !== (through.at(-1)?.heading ?? from)) through.push({ heading, at })
    }
    return { sweep, through }
}
