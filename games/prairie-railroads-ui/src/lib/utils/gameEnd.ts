import type { HydratedPrairieGameState } from '@tabletop/prairie-railroads'

export type RankingRow = { playerId: string; cash: number; place: number }

export type GameEndView = { winnerIds: readonly string[]; ranking: RankingRow[] }

// The winners the game recorded, and every player ranked by final cash; equal cash shares a
// place.
export function gameEndView(state: HydratedPrairieGameState): GameEndView {
    const byCash = state.players
        .map((player) => ({ playerId: player.playerId, cash: player.cash }))
        .toSorted((a, b) => b.cash - a.cash)
    return {
        winnerIds: state.winningPlayerIds,
        ranking: byCash.map((row) => ({
            ...row,
            place: byCash.findIndex((other) => other.cash === row.cash) + 1
        }))
    }
}
