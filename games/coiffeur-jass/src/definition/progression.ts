import type { GameProgress, GameProgression } from '@tabletop/common'
import type { CoiffeurJassProjectedState } from '../model/gameState.js'

export class CoiffeurJassProgression implements GameProgression<CoiffeurJassProjectedState> {
    progress(state: CoiffeurJassProjectedState): GameProgress {
        const hand = state.roundManager.series.length
        const finished = state.roundManager.series.filter((round) => round.end !== undefined).length
        const lastHand = hand >= state.totalDeals
        return {
            fraction: finished / state.totalDeals,
            label: `Deal ${hand} of ${state.totalDeals}`,
            ...(lastHand ? { final: true } : {})
        }
    }
}
