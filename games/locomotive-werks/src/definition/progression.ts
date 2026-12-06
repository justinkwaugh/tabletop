import type { GameProgress, GameProgression } from '@tabletop/common'
import type { LwProjectedState } from '../model/gameState.js'
import { LOCOMOTIVES, WINNING_CASH, chainIndex } from '../model/locomotives.js'

// The game ends once someone has $300 after taxes, but cash rises and falls through every round,
// so the bar follows the board's technology instead, which only moves on: the place in the chain of
// the newest locomotive anyone has developed. Newer locomotives earn more, so it tracks the money
// in play; the label gives the richest player's cash. The chain's end counts short of 1, which
// only the game's end reaches.
export class LwProgression implements GameProgression<LwProjectedState> {
    progress(state: LwProjectedState): GameProgress {
        const richest = Math.max(...state.players.map((player) => player.cash))
        const round = state.roundManager.series.length
        const label = `Round ${round} · Richest $${richest} of $${WINNING_CASH}`
        if (state.result) {
            return { fraction: 1, label, final: true }
        }
        const newest = Math.max(
            -1,
            ...state.players.flatMap((player) => player.developed.map(chainIndex))
        )
        return { fraction: (newest + 1) / (LOCOMOTIVES.length + 1), label }
    }
}
