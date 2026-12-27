import type { GameScoring } from '@tabletop/common'
import {
    HydratedRoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { wealthOf } from '../model/wealth.js'

export class RoadsAndBoatsScoring implements GameScoring<RoadsAndBoatsProjectedState> {
    finalScores(state: RoadsAndBoatsProjectedState): Record<string, number> {
        const hydrated = new HydratedRoadsAndBoatsGameState(state)
        return Object.fromEntries(
            state.players.map(({ playerId }) => [playerId, wealthOf(hydrated, playerId).total])
        )
    }
}
