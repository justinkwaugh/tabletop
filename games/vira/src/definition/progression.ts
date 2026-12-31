import type { GameProgress, GameProgression } from '@tabletop/common'
import type { ViraProjectedState } from '../model/gameState.js'

export class ViraProgression implements GameProgression<ViraProjectedState> {
    progress(state: ViraProjectedState): GameProgress {
        const deal = state.roundManager.series.length
        const finished = state.roundManager.series.filter((round) => round.end !== undefined).length
        const lastDeal = deal >= state.totalDeals
        return {
            fraction: finished / state.totalDeals,
            label: `Deal ${deal} of ${state.totalDeals}`,
            ...(lastDeal ? { final: true } : {})
        }
    }
}
