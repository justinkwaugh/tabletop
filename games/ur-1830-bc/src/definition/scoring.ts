import type { GameScoring } from '@tabletop/common'
import { HydratedUrGameState, type UrGameState } from '../model/gameState.js'
import { wealth } from '../model/rounds.js'

// End of the game: money plus land at the current sale prices.
export class UrScoring implements GameScoring<UrGameState> {
    finalScores(state: UrGameState): Record<string, number> {
        const hydrated = new HydratedUrGameState(structuredClone(state))
        return Object.fromEntries(
            hydrated.players.map((player) => [player.playerId, wealth(hydrated, player.playerId)])
        )
    }
}
