import {
    assertExists,
    isCallGameAction,
    type CallGameAction,
    type GameAction,
    type OffsetCoordinates
} from '@tabletop/common'
import { isMoveStack, isPlacePiece, type Direction, type PlacedAs } from '@tabletop/tak'

type Span = { id: string; firstIndex: number; lastIndex: number; playerId: string }

export type PlaceEntry = Span & {
    kind: 'place'
    coords: OffsetCoordinates
    as: PlacedAs
    pieceId: number
}

export type MoveEntry = Span & {
    kind: 'move'
    from: OffsetCoordinates
    direction: Direction
    drops: number[]
    flattened: boolean
}

export type PlayerEntry = PlaceEntry | MoveEntry

// A call, a concession or a stall ends the game with a system action of its own.
export type CallEntry = {
    kind: 'call'
    id: string
    firstIndex: number
    lastIndex: number
    action: CallGameAction
}

export type HistoryEntry = PlayerEntry | CallEntry

export function historyEntries(actions: readonly GameAction[]): HistoryEntry[] {
    return actions.flatMap((action, index): HistoryEntry[] => {
        const span = { id: action.id, firstIndex: index, lastIndex: index }
        if (isCallGameAction(action)) return [{ ...span, kind: 'call', action }]
        if (isPlacePiece(action)) {
            assertExists(action.metadata, 'A processed placement records its piece')
            return [
                {
                    ...span,
                    kind: 'place',
                    playerId: action.playerId,
                    coords: action.coords,
                    as: action.as,
                    pieceId: action.metadata.pieceId
                }
            ]
        }
        if (isMoveStack(action)) {
            assertExists(action.metadata, 'A processed move records whether it flattened a wall')
            return [
                {
                    ...span,
                    kind: 'move',
                    playerId: action.playerId,
                    from: action.from,
                    direction: action.direction,
                    drops: action.drops,
                    flattened: action.metadata.flattened === true
                }
            ]
        }
        return []
    })
}
