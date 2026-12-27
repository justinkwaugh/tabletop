import type { GameProgress, GameProgression } from '@tabletop/common'
import { HydratedDoppelkopfGameState, type DoppelkopfProjectedState } from '../model/gameState.js'

export class DoppelkopfProgression implements GameProgression<DoppelkopfProjectedState> {
    progress(data: DoppelkopfProjectedState): GameProgress {
        const state = new HydratedDoppelkopfGameState(structuredClone(data))
        const played = state.dealNumber() - 1 + state.tricks.length / state.handSize()
        return {
            fraction: played / state.totalDeals,
            label: state.isLastDeal()
                ? 'Last deal'
                : `Deal ${state.dealNumber()} of ${state.totalDeals}`,
            ...(state.isLastDeal() ? { final: true } : {})
        }
    }
}
