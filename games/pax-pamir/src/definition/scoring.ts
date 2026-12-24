import type { GameScoring } from '@tabletop/common'
import { FinaleReason, type PaxProjectedState } from '../model/gameState.js'

// Influence in the empire that prevailed or victory points in Nation Building. After a last Topple
// that failed, military stars rank the players (H5.1), and only rupees are left to break ties.
export class PaxScoring implements GameScoring<PaxProjectedState> {
    finalScores(state: PaxProjectedState): Record<string, number> {
        if (!state.finale) return {}
        const { reason, standings } = state.finale
        return Object.fromEntries(
            standings.map(({ playerId, score, stars }) => [
                playerId,
                reason === FinaleReason.LastToppleFailed ? stars : score
            ])
        )
    }
}
