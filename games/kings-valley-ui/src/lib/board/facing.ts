import { Color, type GameAction, type Point } from '@tabletop/common'
import {
    isMovePiece,
    type Cell,
    type CellShape,
    type PieceId,
    type Side
} from '@tabletop/kings-valley'
import type { BoardView } from './view.js'
import { nearestHeading } from './looks.js'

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
    return nearestHeading((Math.atan2(-way.y, way.x) * 180) / Math.PI, view.shape)
}

export function armiesLine(view: BoardView): Point {
    const { valley, size } = view.geometry
    return view.heading(valley, valley + size)
}

export function facingOf(view: BoardView, side: Side, move: Move | undefined): number {
    if (move !== undefined) return headingOf(view, move.from, move.to)
    const way = armiesLine(view)
    const up = nearestHeading((Math.atan2(-way.y, way.x) * 180) / Math.PI, view.shape)
    return side === Color.White ? up : (up + 180) % 360
}

export type Turn = {
    // Degrees round, anticlockwise on screen, the shorter way.
    sweep: number
    // Each heading on the way, ending at the last, with how far round the turn it shows: once it
    // is the nearest.
    through: { heading: number; at: number }[]
}

export function turnBetween(from: number, to: number, shape: CellShape): Turn {
    const sweep = ((to - from + 540) % 360) - 180
    const through: Turn['through'] = []
    if (sweep === 0) return { sweep, through }
    for (let step = 1; step <= 24; step++) {
        const at = step / 24
        const heading = nearestHeading(from + sweep * at, shape)
        if (heading !== (through.at(-1)?.heading ?? from)) through.push({ heading, at })
    }
    return { sweep, through }
}
