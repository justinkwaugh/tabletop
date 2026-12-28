import { MachineState } from '../definition/states.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'

export function simultaneousGroupId(state: HydratedRoadsAndBoatsGameState): string | undefined {
    if (state.oneAtATime) return undefined
    switch (state.machineState) {
        case MachineState.FiringPlants:
            return `plants-${state.turn + 1}`
        case MachineState.Working:
            return `turn-${state.turn}`
        case MachineState.Trading:
            return `trade-${state.turn}`
        default:
            return undefined
    }
}
