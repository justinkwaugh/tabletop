import type { ExplorationPopulation, GameExploration } from '@tabletop/common'
import type { UrGameState } from '../model/gameState.js'

export class UrGameExploration implements GameExploration<UrGameState> {
    createFromCanonicalState(state: UrGameState): UrGameState {
        return structuredClone(state)
    }

    createFromProjectedState({ state }: ExplorationPopulation<UrGameState>): UrGameState {
        return structuredClone(state)
    }
}
