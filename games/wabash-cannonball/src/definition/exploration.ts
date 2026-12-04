import type { ExplorationPopulation, GameExploration } from '@tabletop/common'
import type { WabashGameState } from '../model/gameState.js'

export class WabashGameExploration implements GameExploration<WabashGameState> {
    createFromCanonicalState(state: WabashGameState): WabashGameState {
        return structuredClone(state)
    }

    createFromProjectedState({ state }: ExplorationPopulation<WabashGameState>): WabashGameState {
        return structuredClone(state)
    }
}
