import type { GameScoring } from '@tabletop/common'
import type { TakGameState } from '../model/gameState.js'

// Tak is won or lost; roads and flat counts only decide who. The winner scores 1 and the loser 0, and
// a draw gives both players 1.
export class TakScoring implements GameScoring<TakGameState> {
    finalScores(state: TakGameState): Record<string, number> {
        return Object.fromEntries(
            state.players.map((player) => [
                player.playerId,
                state.winningPlayerIds.includes(player.playerId) ? 1 : 0
            ])
        )
    }
}
