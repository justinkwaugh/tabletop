import type { GameProgress, GameProgression } from '@tabletop/common'
import { HydratedAmazonsGameState, type AmazonsGameState } from '../model/gameState.js'

// A rough length: most games are decided by about this many arrows, of the 92 squares free.
const TYPICAL_ARROWS = 70

export class AmazonsProgression implements GameProgression<AmazonsGameState> {
    progress(state: AmazonsGameState): GameProgress {
        const board = new HydratedAmazonsGameState(state).board
        const arrows = board.arrows.length
        return {
            fraction: Math.min(1, arrows / TYPICAL_ARROWS),
            label: `${arrows} ${arrows === 1 ? 'arrow' : 'arrows'} shot`,
            ...(board.territory().sealed ? { final: true } : {})
        }
    }
}
