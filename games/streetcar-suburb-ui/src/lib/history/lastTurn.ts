import type { GameAction } from '@tabletop/common'
import type { Cell, EdgeId } from '@tabletop/streetcar-suburb'
import { historyEntries, type TurnEntry } from './historyEntries.js'

export type RecentTurn = { playerId?: string; edges: EdgeId[]; cell?: Cell }

// The turn to show as just played: the last one, or while a player is partway through their own
// turn, the one before it, which they are answering.
export function recentTurn(actions: readonly GameAction[], acting?: string): RecentTurn {
    const turns = historyEntries(actions).filter(
        (entry): entry is TurnEntry => entry.kind === 'turn'
    )
    const last = turns.at(-1)
    const shown = last !== undefined && last.playerId === acting ? turns.at(-2) : last
    if (shown === undefined) return { edges: [] }
    return {
        playerId: shown.playerId,
        edges: shown.steps.flatMap((step) => (step.kind === 'line' ? [step.edge] : [])),
        cell: shown.steps.find((step) => step.kind === 'house')?.cell
    }
}
