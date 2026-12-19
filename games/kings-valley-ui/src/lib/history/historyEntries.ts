import { assertExists, isCallGameAction, type GameAction } from '@tabletop/common'
import {
    isKingPiece,
    isMovePiece,
    isPushPillar,
    pieceSide,
    type Cell,
    type GameEnding,
    type Side
} from '@tabletop/kings-valley'

type Span = { id: string; firstIndex: number; lastIndex: number }
type Played = Span & { playerId: string; side: Side; from: Cell; to: Cell; ending?: GameEnding }

// A piece's slide, which is a whole turn.
export type MoveEntry = Played & { kind: 'move'; king: boolean }

// A moon token spent to push a pillar stone a step.
export type PushEntry = Played & { kind: 'push' }

// A game called, conceded or ended as stalled.
export type CallEntry = Span & { kind: 'call'; action: GameAction }

export type HistoryEntry = MoveEntry | PushEntry | CallEntry

// What the entries need to know of the game: which pieces are kings (the first of each side's
// `piecesPerSide`), and which side each player plays.
export type Seating = { piecesPerSide: number; sideOf: (playerId: string) => Side }

export function historyEntries(
    actions: readonly GameAction[],
    { piecesPerSide, sideOf }: Seating
): HistoryEntry[] {
    const entries: HistoryEntry[] = []
    actions.forEach((action, index) => {
        const span = { id: action.id, firstIndex: index, lastIndex: index }
        if (isMovePiece(action)) {
            assertExists(action.metadata, 'A processed move records where the piece left')
            entries.push({
                ...span,
                kind: 'move',
                playerId: action.playerId,
                side: pieceSide(action.pieceId, piecesPerSide),
                king: isKingPiece(action.pieceId, piecesPerSide),
                from: action.metadata.from,
                to: action.to,
                ending: action.metadata.ending
            })
        } else if (isPushPillar(action)) {
            assertExists(action.metadata, 'A processed push records where the pillar stood')
            entries.push({
                ...span,
                kind: 'push',
                playerId: action.playerId,
                side: sideOf(action.playerId),
                from: action.metadata.from,
                to: action.to,
                ending: action.metadata.ending
            })
        } else if (isCallGameAction(action)) {
            entries.push({ ...span, kind: 'call', action })
        }
    })
    return entries
}
