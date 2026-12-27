import type { GameProgress, GameProgression } from '@tabletop/common'
import { HydratedKingsValleyGameState, type KingsValleyGameState } from '../model/gameState.js'

// A rough length: most games are decided within about this many moves.
const TYPICAL_MOVES = 40

export class KingsValleyProgression implements GameProgression<KingsValleyGameState> {
    progress(state: KingsValleyGameState): GameProgress {
        const moves = new HydratedKingsValleyGameState(state).movesPlayed()
        return {
            fraction: Math.min(1, moves / TYPICAL_MOVES),
            label: `${moves} ${moves === 1 ? 'move' : 'moves'} played`
        }
    }
}
