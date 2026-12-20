import type { GameScoring } from '@tabletop/common'
import { HydratedZimbabweGameState, type ZimbabweGameState } from '../model/gameState.js'
import { standings } from '../model/requirements.js'

// The score is how far a player went past their own requirement, which is what decides the
// winner; it is negative for a player who fell short. Victory points only break a tie.
export class ZimbabweScoring implements GameScoring<ZimbabweGameState> {
    finalScores(state: ZimbabweGameState): Record<string, number> {
        const hydrated = new HydratedZimbabweGameState(structuredClone(state))
        return Object.fromEntries(
            standings(hydrated).map((standing) => [standing.playerId, standing.margin])
        )
    }
}
