import type { GameScoring } from '@tabletop/common'
import type { VoloGameState } from '../model/gameState.js'

// Volo is won or lost without points: the winner scores 1 and the loser 0, and a draw gives both
// players 1.
export class VoloScoring implements GameScoring<VoloGameState> {
    finalScores(state: VoloGameState): Record<string, number> {
        return Object.fromEntries(
            state.players.map((player) => [
                player.playerId,
                state.winningPlayerIds.includes(player.playerId) ? 1 : 0
            ])
        )
    }
}
