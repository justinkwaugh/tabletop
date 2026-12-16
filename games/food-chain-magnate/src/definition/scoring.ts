import type { GameScoring } from '@tabletop/common'
import type { FoodChainProjectedState } from '../model/gameState.js'

export class FoodChainScoring implements GameScoring<FoodChainProjectedState> {
    finalScores(state: FoodChainProjectedState): Record<string, number> {
        return Object.fromEntries(state.players.map((player) => [player.playerId, player.cash]))
    }
}
