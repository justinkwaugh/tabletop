import {
    assert,
    assertExists,
    type ExplorationPopulation,
    type GameExploration,
    type Visibility
} from '@tabletop/common'
import { reserveChoices } from './contents.js'
import { rulesOf } from './gameConfig.js'
import { MachineState } from './states.js'
import type { FoodChainProjectedState } from '../model/gameState.js'

// The reserve cards the rivals of a player who has looked at them all hold between them: every
// card seen but the player's own.
function rivalReservesSeen(
    state: FoodChainProjectedState,
    perspective: Visibility.Perspective
): number[] | undefined {
    if (perspective.kind !== 'player') return undefined
    const viewer = state.players.find((player) => player.playerId === perspective.playerId)
    assertExists(viewer, `No chain ${perspective.playerId} is in the game`)
    if (viewer.reservesSeen === undefined) return undefined
    assertExists(viewer.reserve, 'A chain that has seen the reserve cards holds one of them')
    const own = viewer.reservesSeen.indexOf(viewer.reserve)
    assert(own >= 0, 'The reserve cards a chain has seen include its own')
    return viewer.reservesSeen.filter((_card, index) => index !== own)
}

// A hypothetical game knows only what the player knows: a rival still settling a structure is
// taken to send nobody to work, and an unseen reserve card to be the middle one. A player who
// has seen the reserve cards knows which the rivals hold but not who holds which, so they are
// dealt to the rivals in seating order.
export class FoodChainGameExploration implements GameExploration<FoodChainProjectedState> {
    createFromCanonicalState(state: FoodChainProjectedState): FoodChainProjectedState {
        return structuredClone(state)
    }

    createFromProjectedState({
        game,
        state,
        perspective
    }: ExplorationPopulation<FoodChainProjectedState>): FoodChainProjectedState {
        const result = structuredClone(state)
        const rules = rulesOf(game.config)
        const restructuring = result.machineState === MachineState.Restructuring
        const reservesHidden =
            rules.reserve &&
            result.reserve === undefined &&
            result.machineState !== MachineState.FirstRestaurants
        const seen = rivalReservesSeen(result, perspective)
        const [, middle] = reserveChoices(rules)
        for (const player of result.players) {
            const waiting = result.activePlayerIds.includes(player.playerId)
            if (restructuring && !waiting && player.structure === undefined) player.structure = []
            const choosing = result.machineState === MachineState.ChoosingReserve && waiting
            if (reservesHidden && !choosing && player.reserve === undefined) {
                const card = seen ? seen.shift() : middle
                assertExists(card, 'Every rival holds one of the reserve cards seen')
                player.reserve = card
            }
        }
        return result
    }
}
