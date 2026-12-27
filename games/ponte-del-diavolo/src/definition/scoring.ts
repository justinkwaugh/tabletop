import type { GameScoring } from '@tabletop/common'
import { HydratedPonteGameState, type PonteGameState } from '../model/gameState.js'

// Each player's points: their networks of bridged islands, scored 1, 3, 6, 10, … by size.
export class PonteScoring implements GameScoring<PonteGameState> {
    finalScores(state: PonteGameState): Record<string, number> {
        const hydrated = new HydratedPonteGameState(state)
        return Object.fromEntries(
            hydrated.players.map((player) => [
                player.playerId,
                hydrated.standing(player.playerId).points
            ])
        )
    }
}
