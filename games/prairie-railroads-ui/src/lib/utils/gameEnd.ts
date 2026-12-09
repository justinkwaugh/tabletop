import type { GameAction } from '@tabletop/common'
import { GameEnd, isFinalPayoff, type HydratedPrairieGameState } from '@tabletop/prairie-railroads'

export type RankingRow = { playerId: string; cash: number; place: number }

export type GameEndView = {
    winnerIds: readonly string[]
    ranking: RankingRow[]
    // What ended the game, as a short label.
    endLabel?: string
}

const END_LABELS: Record<GameEnd, string> = {
    [GameEnd.EighthPayDividends]: 'Eighth Pay Dividends',
    [GameEnd.OutOfCards]: 'Out of cards'
}

// The winners the game recorded, every player ranked by final cash (equal cash shares a place),
// and what ended the game, from the final payoff's metadata.
export function gameEndView(
    state: HydratedPrairieGameState,
    actions: readonly GameAction[]
): GameEndView {
    const byCash = state.players
        .map((player) => ({ playerId: player.playerId, cash: player.cash }))
        .toSorted((a, b) => b.cash - a.cash)
    const end = actions.findLast(isFinalPayoff)?.metadata?.end
    return {
        winnerIds: state.winningPlayerIds,
        ranking: byCash.map((row) => ({
            ...row,
            place: byCash.findIndex((other) => other.cash === row.cash) + 1
        })),
        ...(end === undefined ? {} : { endLabel: END_LABELS[end] })
    }
}
