import type { GameScoring } from '@tabletop/common'
import type { WabashGameState } from '../model/gameState.js'

export class WabashScoring implements GameScoring<WabashGameState> {
    finalScores(state: WabashGameState): Record<string, number> {
        return Object.fromEntries(state.players.map((player) => [player.playerId, 0]))
    }
}
