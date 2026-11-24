import type { GameScoring } from '@tabletop/common'
import type { PrairieGameState } from '../model/gameState.js'

// Each player scores their cash once the final payoff is paid.
export class PrairieScoring implements GameScoring<PrairieGameState> {
    finalScores(state: PrairieGameState): Record<string, number> {
        return Object.fromEntries(state.players.map((player) => [player.playerId, player.cash]))
    }
}
