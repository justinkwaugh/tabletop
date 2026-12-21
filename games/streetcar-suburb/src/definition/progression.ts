import type { GameProgress, GameProgression } from '@tabletop/common'
import { HydratedStreetcarGameState, type StreetcarGameState } from '../model/gameState.js'

// Games end after about this many houses are taken.
const TYPICAL_HOUSES = 26

export class StreetcarProgression implements GameProgression<StreetcarGameState> {
    progress(state: StreetcarGameState): GameProgress {
        const hydrated = new HydratedStreetcarGameState(state)
        const taken = hydrated.players.reduce((sum, player) => sum + player.taken.length, 0)
        return {
            fraction: Math.min(1, taken / TYPICAL_HOUSES),
            label: `${taken} ${taken === 1 ? 'house' : 'houses'} taken`
        }
    }
}
