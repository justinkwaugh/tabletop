import type { GameAction } from '@tabletop/common'
import {
    EndCondition,
    isPayGeneralDividends,
    type HydratedWabashGameState
} from '@tabletop/wabash-cannonball'

export type RankingRow = { playerId: string; cash: number; place: number; lastDividends: number }

export type GameEndView = {
    winnerIds: readonly string[]
    ranking: RankingRow[]
    // What ended the game, as short labels.
    endLabels: string[]
}

export const END_LABELS: Record<EndCondition, string> = {
    [EndCondition.TrackBuilt]: 'Railroads out of track',
    [EndCondition.SharesSold]: 'Railroads sold out',
    [EndCondition.DevelopmentCubes]: 'Development cubes running out',
    [EndCondition.DetroitDeveloped]: 'Detroit fully developed'
}

// The winners the game recorded, every player ranked by final cash (equal cash shares a place)
// with what the last General Dividends paid them, and what ended the game, from that action's
// metadata.
export function gameEndView(
    state: HydratedWabashGameState,
    actions: readonly GameAction[]
): GameEndView {
    const last = actions.findLast(isPayGeneralDividends)?.metadata
    const paid = (playerId: string) =>
        (last?.payouts ?? [])
            .filter((payout) => payout.playerId === playerId)
            .reduce((total, payout) => total + payout.amount, 0)
    const byCash = state.players
        .map((player) => ({ playerId: player.playerId, cash: player.cash }))
        .toSorted((a, b) => b.cash - a.cash)
    return {
        winnerIds: state.winningPlayerIds,
        ranking: byCash.map((row) => ({
            ...row,
            place: byCash.findIndex((other) => other.cash === row.cash) + 1,
            lastDividends: paid(row.playerId)
        })),
        endLabels: (last?.endConditions ?? []).map((condition) => END_LABELS[condition])
    }
}

// "Dana wins", or "Dana, Rhys and Ann share the win".
export function winnerLine(names: readonly string[]): string {
    if (names.length < 2) {
        return `${names.join('')} wins`
    }
    return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} share the win`
}
