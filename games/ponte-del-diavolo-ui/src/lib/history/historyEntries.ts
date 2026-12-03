import { assertExists, isCallGameAction, type GameAction } from '@tabletop/common'
import {
    isBuildBridge,
    isPass,
    isPlaceTile,
    isSwapColors,
    type TileColor
} from '@tabletop/ponte-del-diavolo'

type Span = { id: string; firstIndex: number; lastIndex: number }
type Played = Span & {
    playerId: string
    // Players whose turns passed after this, for want of a move.
    passedPlayerIds: readonly string[]
}

// A turn's tiles: two, or one where history starts between them.
export type TilesEntry = Played & {
    kind: 'tiles'
    squares: string[]
    color: TileColor
    islands: number
    // The points the turn gained its player.
    gained: number
}

export type BridgeEntry = Played & {
    kind: 'bridge'
    from: string
    to: string
    color: TileColor
    gained: number
}

export type PassEntry = Played & { kind: 'pass' }
export type SwapEntry = Played & { kind: 'swap' }

// A game called, conceded or ended as stalled.
export type CallEntry = Span & { kind: 'call'; action: GameAction }

export type PlayedEntry = TilesEntry | BridgeEntry | PassEntry | SwapEntry
export type HistoryEntry = PlayedEntry | CallEntry

export function historyEntries(actions: readonly GameAction[]): HistoryEntry[] {
    const entries: HistoryEntry[] = []
    actions.forEach((action, index) => {
        const span = { id: action.id, firstIndex: index, lastIndex: index }
        if (isPlaceTile(action)) {
            assertExists(action.metadata, 'A processed tile records what it did')
            const { color, second, formsIsland, gained, passedPlayerIds = [] } = action.metadata
            const last = entries.at(-1)
            // A turn's second tile joins its first, unless history starts between them.
            if (
                second &&
                last?.kind === 'tiles' &&
                last.playerId === action.playerId &&
                last.squares.length === 1
            ) {
                entries[entries.length - 1] = {
                    ...last,
                    lastIndex: index,
                    squares: [...last.squares, action.square],
                    islands: last.islands + (formsIsland ? 1 : 0),
                    gained: last.gained + gained,
                    passedPlayerIds
                }
                return
            }
            entries.push({
                ...span,
                kind: 'tiles',
                playerId: action.playerId,
                squares: [action.square],
                color,
                islands: formsIsland ? 1 : 0,
                gained,
                passedPlayerIds
            })
            return
        }
        if (isBuildBridge(action)) {
            assertExists(action.metadata, 'A processed bridge records what it did')
            entries.push({
                ...span,
                kind: 'bridge',
                playerId: action.playerId,
                from: action.from,
                to: action.to,
                color: action.metadata.color,
                gained: action.metadata.gained,
                passedPlayerIds: action.metadata.passedPlayerIds ?? []
            })
            return
        }
        if (isPass(action)) {
            entries.push({
                ...span,
                kind: 'pass',
                playerId: action.playerId,
                passedPlayerIds: action.metadata?.passedPlayerIds ?? []
            })
            return
        }
        if (isSwapColors(action)) {
            entries.push({
                ...span,
                kind: 'swap',
                playerId: action.playerId,
                passedPlayerIds: action.metadata?.passedPlayerIds ?? []
            })
            return
        }
        if (isCallGameAction(action)) {
            entries.push({ ...span, kind: 'call', action })
        }
    })
    return entries
}
