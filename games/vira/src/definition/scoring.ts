import type { GameScoring } from '@tabletop/common'
import type { ViraProjectedState } from '../model/gameState.js'

// Scores are balances in pinnar.
export class ViraScoring implements GameScoring<ViraProjectedState> {
    finalScores(state: ViraProjectedState): Record<string, number> {
        return Object.fromEntries(state.players.map((player) => [player.playerId, player.balance]))
    }
}
