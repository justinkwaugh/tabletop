import type { GameScoring } from '@tabletop/common'
import type { ZarkCityGameState } from '../model/gameState.js'

// Won or lost: the winner scores 1.
export class ZarkCityScoring implements GameScoring<ZarkCityGameState> {
    finalScores(state: ZarkCityGameState): Record<string, number> {
        return Object.fromEntries(
            state.players.map((player) => [
                player.playerId,
                state.winningPlayerIds.includes(player.playerId) ? 1 : 0
            ])
        )
    }
}
