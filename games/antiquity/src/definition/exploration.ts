import { remove, shuffle, type ExplorationPopulation, type GameExploration } from '@tabletop/common'
import { EXPLORATION_GOODS } from '../components/setup.js'
import type { AntiquityProjectedState } from '../model/gameState.js'

// Nobody knows what the counters hide, so the goods not yet discovered are dealt afresh.
export class AntiquityGameExploration implements GameExploration<AntiquityProjectedState> {
    createFromCanonicalState(state: AntiquityProjectedState): AntiquityProjectedState {
        return structuredClone(state)
    }

    createFromProjectedState({
        state,
        random
    }: ExplorationPopulation<AntiquityProjectedState>): AntiquityProjectedState {
        const result = structuredClone(state)
        const unseen = result.players.flatMap(() => [...EXPLORATION_GOODS])
        for (const good of result.discovered) remove(unseen, good)
        shuffle(unseen, random)
        result.buried = result.countryside.counters.map((hex, index) => ({
            hex,
            good: unseen[index]
        }))
        return result
    }
}
