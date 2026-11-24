import type { GameScoring } from '@tabletop/common'
import type { PrairieGameState } from '../model/gameState.js'

export class PrairieScoring implements GameScoring<PrairieGameState> {
    finalScores(state: PrairieGameState): Record<string, number> {
        return Object.fromEntries(state.players.map((player) => [player.playerId, 0]))
    }
}
