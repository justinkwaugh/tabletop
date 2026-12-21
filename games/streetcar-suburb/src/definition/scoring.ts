import type { GameScoring } from '@tabletop/common'
import { HydratedStreetcarGameState, type StreetcarGameState } from '../model/gameState.js'

export class StreetcarScoring implements GameScoring<StreetcarGameState> {
    finalScores(state: StreetcarGameState): Record<string, number> {
        const hydrated = new HydratedStreetcarGameState(state)
        return Object.fromEntries(
            hydrated.players.map((player) => [
                player.playerId,
                hydrated.score(player.playerId).total
            ])
        )
    }
}
