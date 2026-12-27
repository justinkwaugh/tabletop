import type { ExplorationPopulation, GameExploration } from '@tabletop/common'
import type { RoadsAndBoatsProjectedState } from '../model/gameState.js'

// Nothing lies hidden: only the draws from the mines are not known beforehand.
export class RoadsAndBoatsGameExploration implements GameExploration<RoadsAndBoatsProjectedState> {
    createFromCanonicalState(state: RoadsAndBoatsProjectedState): RoadsAndBoatsProjectedState {
        return structuredClone(state)
    }

    createFromProjectedState({
        state
    }: ExplorationPopulation<RoadsAndBoatsProjectedState>): RoadsAndBoatsProjectedState {
        return structuredClone(state)
    }
}
