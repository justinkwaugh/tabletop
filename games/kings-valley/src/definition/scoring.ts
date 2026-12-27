import type { GameScoring } from '@tabletop/common'
import type { KingsValleyGameState } from '../model/gameState.js'

export class KingsValleyScoring implements GameScoring<KingsValleyGameState> {
    finalScores(state: KingsValleyGameState): Record<string, number> {
        return Object.fromEntries(
            state.players.map((player) => [
                player.playerId,
                state.winningPlayerIds.includes(player.playerId) ? 1 : 0
            ])
        )
    }
}
