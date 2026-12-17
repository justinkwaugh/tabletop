import type { GameProgress, GameProgression } from '@tabletop/common'
import { BANK_PER_PLAYER } from '../components/setup.js'
import type { FoodChainProjectedState } from '../model/gameState.js'
import { reserveOutcome } from '../model/reserve.js'

// The game has no fixed length: the money paid out of the bank measures how far it has come,
// with the first bank as the first half until the reserve is known.
export class FoodChainProgression implements GameProgression<FoodChainProjectedState> {
    progress(state: FoodChainProjectedState): GameProgress {
        const turn = state.rounds.series.length
        if (turn === 0) return { fraction: 0, label: 'First restaurants' }
        const first = BANK_PER_PLAYER * state.players.length
        const reserve = state.reserve && reserveOutcome(state.reserve).added
        const fraction =
            reserve === undefined
                ? Math.max(0, (first - state.bank) / first) / 2
                : 0.5 + Math.max(0, (reserve - state.bank) / Math.max(1, reserve)) / 2
        return {
            fraction: state.result !== undefined ? 1 : Math.min(1, fraction),
            label: `Turn ${turn} · Bank $${state.bank}`,
            ...(state.bankBreaks > 0 ? { final: true } : {})
        }
    }
}
