import type { GameScoring } from '@tabletop/common'
import type { CoiffeurJassProjectedState } from '../model/gameState.js'
import { netScore } from '../model/playerState.js'

export class CoiffeurJassScoring implements GameScoring<CoiffeurJassProjectedState> {
    finalScores(state: CoiffeurJassProjectedState): Record<string, number> {
        return Object.fromEntries(
            state.players.map((player) => [player.playerId, netScore(player)])
        )
    }
}
