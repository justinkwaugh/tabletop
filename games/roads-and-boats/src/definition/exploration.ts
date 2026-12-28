import type { ExplorationPopulation, GameExploration } from '@tabletop/common'
import type { RoadsAndBoatsProjectedState } from '../model/gameState.js'

// There one player plays for everybody.
function toExplore(state: RoadsAndBoatsProjectedState): RoadsAndBoatsProjectedState {
    const isAlone = state.players.length === 1
    return { ...structuredClone(state), ...(isAlone ? {} : { oneAtATime: true as const }) }
}

// Nothing lies hidden: only the draws from the mines are not known beforehand.
export class RoadsAndBoatsGameExploration implements GameExploration<RoadsAndBoatsProjectedState> {
    createFromCanonicalState(state: RoadsAndBoatsProjectedState): RoadsAndBoatsProjectedState {
        return toExplore(state)
    }

    createFromProjectedState({
        state
    }: ExplorationPopulation<RoadsAndBoatsProjectedState>): RoadsAndBoatsProjectedState {
        return toExplore(state)
    }
}
