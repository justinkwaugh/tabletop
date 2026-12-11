import type { GameScoring } from '@tabletop/common'
import type { AmazonsGameState } from '../model/gameState.js'

export class AmazonsScoring implements GameScoring<AmazonsGameState> {
    finalScores(state: AmazonsGameState): Record<string, number> {
        return Object.fromEntries(
            state.players.map((player) => [
                player.playerId,
                state.winningPlayerIds.includes(player.playerId) ? 1 : 0
            ])
        )
    }
}
