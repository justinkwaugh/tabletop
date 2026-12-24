import type { GameScoring } from '@tabletop/common'
import type { PaxProjectedState } from '../model/gameState.js'

// Influence in the empire that prevailed or victory points in Nation Building. After a last Topple
// that failed there is only the tie-breaker, and so no score.
export class PaxScoring implements GameScoring<PaxProjectedState> {
    finalScores(state: PaxProjectedState): Record<string, number> {
        const standings = state.finale?.standings ?? []
        return Object.fromEntries(standings.map(({ playerId, score }) => [playerId, score]))
    }
}
