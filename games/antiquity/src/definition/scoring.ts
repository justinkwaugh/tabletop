import type { GameScoring } from '@tabletop/common'
import type { AntiquityProjectedState } from '../model/gameState.js'

// Antiquity has no points: every winner scores 1 and everyone else 0.
export class AntiquityScoring implements GameScoring<AntiquityProjectedState> {
    finalScores(state: AntiquityProjectedState): Record<string, number> {
        return Object.fromEntries(
            state.players.map(({ playerId }) => [
                playerId,
                state.winningPlayerIds.includes(playerId) ? 1 : 0
            ])
        )
    }
}
