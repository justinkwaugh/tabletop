import type { GameScoring } from '@tabletop/common'
import { HydratedZarcanaGameState, type ZarcanaGameState } from '../model/gameState.js'

// Each player's score: the territories they alone occupy at the end.
export class ZarcanaScoring implements GameScoring<ZarcanaGameState> {
    finalScores(data: ZarcanaGameState): Record<string, number> {
        const state = new HydratedZarcanaGameState(data)
        return Object.fromEntries(
            state.factions.map((faction) => [faction.playerId, state.scoreOf(faction.id)])
        )
    }
}
