import type { GameScoring } from '@tabletop/common'
import type { WabashGameState } from '../model/gameState.js'

// End of the game: each player scores their cash.
export class WabashScoring implements GameScoring<WabashGameState> {
    finalScores(state: WabashGameState): Record<string, number> {
        return Object.fromEntries(state.players.map((player) => [player.playerId, player.cash]))
    }
}
