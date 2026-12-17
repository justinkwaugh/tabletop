import type { ExplorationPopulation, GameExploration } from '@tabletop/common'
import type { ZimbabweGameState } from '../model/gameState.js'

export class ZimbabweGameExploration implements GameExploration<ZimbabweGameState> {
    createFromCanonicalState(state: ZimbabweGameState): ZimbabweGameState {
        return structuredClone(state)
    }

    createFromProjectedState({
        state
    }: ExplorationPopulation<ZimbabweGameState>): ZimbabweGameState {
        return structuredClone(state)
    }
}
