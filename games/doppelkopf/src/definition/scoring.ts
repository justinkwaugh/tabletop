import type { GameScoring } from '@tabletop/common'
import type { DoppelkopfProjectedState } from '../model/gameState.js'

export class DoppelkopfScoring implements GameScoring<DoppelkopfProjectedState> {
    finalScores(state: DoppelkopfProjectedState): Record<string, number> {
        return Object.fromEntries(state.players.map((player) => [player.playerId, player.score]))
    }
}
