import { assertExists, isCallGameAction, type GameAction } from '@tabletop/common'
import {
    amazonColor,
    isMoveAmazon,
    isShootArrow,
    isSwapColors,
    type AmazonColor,
    type GameEnding,
    type Square
} from '@tabletop/amazons'

type Span = { id: string; firstIndex: number; lastIndex: number }
type Played = Span & { playerId: string; color: AmazonColor }

// A move and the arrow shot after it, or the move alone while its shot is still to come, or
// White's opening move without a shot.
export type TurnEntry = Played & {
    kind: 'turn'
    from: Square
    to: Square
    arrow?: Square
    ending?: GameEnding
}

// A shot whose move came before the history shown begins.
export type ShotEntry = Played & { kind: 'shot'; arrow: Square; ending?: GameEnding }

export type SwapEntry = Span & { kind: 'swap'; playerId: string }

// A game called, conceded or ended as stalled.
export type CallEntry = Span & { kind: 'call'; action: GameAction }

export type HistoryEntry = TurnEntry | ShotEntry | SwapEntry | CallEntry

export function historyEntries(actions: readonly GameAction[]): HistoryEntry[] {
    const entries: HistoryEntry[] = []
    actions.forEach((action, index) => {
        const span = { id: action.id, firstIndex: index, lastIndex: index }
        if (isMoveAmazon(action)) {
            assertExists(action.metadata, 'A processed move records where the amazon left')
            entries.push({
                ...span,
                kind: 'turn',
                playerId: action.playerId,
                color: amazonColor(action.amazonId),
                from: action.metadata.from,
                to: action.to
            })
        } else if (isShootArrow(action)) {
            assertExists(action.metadata, 'A processed shot records its arrow')
            const previous = entries.at(-1)
            if (
                previous?.kind === 'turn' &&
                previous.arrow === undefined &&
                previous.playerId === action.playerId &&
                previous.lastIndex === index - 1
            ) {
                previous.arrow = action.to
                previous.lastIndex = index
                previous.ending = action.metadata.ending
            } else {
                entries.push({
                    ...span,
                    kind: 'shot',
                    playerId: action.playerId,
                    color: amazonColor(action.metadata.amazonId),
                    arrow: action.to,
                    ending: action.metadata.ending
                })
            }
        } else if (isSwapColors(action)) {
            entries.push({ ...span, kind: 'swap', playerId: action.playerId })
        } else if (isCallGameAction(action)) {
            entries.push({ ...span, kind: 'call', action })
        }
    })
    return entries
}
