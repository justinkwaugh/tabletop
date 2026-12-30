import type { GameScoring } from '@tabletop/common'
import type { HorselessProjectedState } from '../model/gameState.js'

export class HorselessScoring implements GameScoring<HorselessProjectedState> {
    finalScores(state: HorselessProjectedState): Record<string, number> {
        return Object.fromEntries(state.players.map(({ playerId, wealth }) => [playerId, wealth]))
    }
}
