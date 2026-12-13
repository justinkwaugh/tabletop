import type { GameProgress, GameProgression } from '@tabletop/common'
import { HydratedZimbabweGameState, type ZimbabweGameState } from '../model/gameState.js'
import { standings } from '../model/requirements.js'

// The game has no fixed length: the player nearest their own requirement measures how far it
// has come.
export class ZimbabweProgression implements GameProgression<ZimbabweGameState> {
    progress(state: ZimbabweGameState): GameProgress {
        const round = state.rounds.series.length
        if (round === 0) return { fraction: 0, label: 'First monuments' }
        const hydrated = new HydratedZimbabweGameState(structuredClone(state))
        const nearest = Math.max(
            ...standings(hydrated).map(
                (standing) => standing.victoryPoints / Math.max(1, standing.requirement)
            )
        )
        return {
            fraction: Math.min(1, nearest),
            label: `Round ${round}`,
            ...(state.result !== undefined ? { final: true } : {})
        }
    }
}
