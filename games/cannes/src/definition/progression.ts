import type { GameProgress, GameProgression } from '@tabletop/common'
import { CIGAR_COUNT } from '../components/setup.js'
import { tilesInPlay } from '../components/tiles.js'
import type { CannesProjectedState } from '../model/gameState.js'

export class CannesProgression implements GameProgression<CannesProjectedState> {
    progress(state: CannesProjectedState): GameProgress {
        const total = tilesInPlay(state.players.length).length
        const stored = state.players.filter(({ storedTile }) => storedTile !== undefined).length
        const left = total - state.tiles.length - stored
        const cigarsLeft = CIGAR_COUNT - state.cigars.length
        const final = left === 0 || cigarsLeft === 0
        return {
            fraction:
                state.result === undefined
                    ? Math.max((total - left) / total, state.cigars.length / CIGAR_COUNT)
                    : 1,
            label: `${left} ${left === 1 ? 'tile' : 'tiles'} and ${cigarsLeft} ${cigarsLeft === 1 ? 'cigar' : 'cigars'} left`,
            ...(final ? { final: true } : {})
        }
    }
}
