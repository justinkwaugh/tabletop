import { MachineState } from '../definition/states.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'

export function groupOfTurn(turn: number): string {
    return `turn-${turn}`
}

export function simultaneousGroupId(state: HydratedRoadsAndBoatsGameState): string | undefined {
    if (state.oneAtATime) return undefined
    switch (state.machineState) {
        case MachineState.FiringPlants:
            return `plants-${state.turn + 1}`
        case MachineState.Working:
            return groupOfTurn(state.turn)
        case MachineState.Trading:
            return `trade-${state.turn}`
        default:
            return undefined
    }
}
