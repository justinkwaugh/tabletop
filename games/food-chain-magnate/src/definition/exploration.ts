import type { ExplorationPopulation, GameExploration } from '@tabletop/common'
import { reserveChoices } from './contents.js'
import { rulesOf } from './gameConfig.js'
import { MachineState } from './states.js'
import type { FoodChainProjectedState } from '../model/gameState.js'

// A hypothetical game knows only what the player knows: a rival still settling a structure is
// taken to send nobody to work, and an unseen reserve card to be the middle one.
export class FoodChainGameExploration implements GameExploration<FoodChainProjectedState> {
    createFromCanonicalState(state: FoodChainProjectedState): FoodChainProjectedState {
        return structuredClone(state)
    }

    createFromProjectedState({
        game,
        state
    }: ExplorationPopulation<FoodChainProjectedState>): FoodChainProjectedState {
        const result = structuredClone(state)
        const restructuring = result.machineState === MachineState.Restructuring
        const reservesHidden =
            rulesOf(game.config).reserve &&
            result.reserve === undefined &&
            result.machineState !== MachineState.FirstRestaurants
        for (const player of result.players) {
            const waiting = result.activePlayerIds.includes(player.playerId)
            if (restructuring && !waiting && player.structure === undefined) player.structure = []
            const choosing = result.machineState === MachineState.ChoosingReserve && waiting
            if (reservesHidden && !choosing && player.reserve === undefined) {
                player.reserve = reserveChoices(rulesOf(game.config))[1]
            }
        }
        return result
    }
}
