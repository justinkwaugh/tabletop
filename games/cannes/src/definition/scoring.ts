import type { GameScoring } from '@tabletop/common'
import type { CannesProjectedState } from '../model/gameState.js'

export class CannesScoring implements GameScoring<CannesProjectedState> {
    finalScores(state: CannesProjectedState): Record<string, number> {
        return Object.fromEntries(state.players.map((player) => [player.playerId, player.score]))
    }
}
