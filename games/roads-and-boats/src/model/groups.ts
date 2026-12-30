import { MachineState } from '../definition/states.js'
import type { RoadsAndBoatsProjectedState } from './gameState.js'

export function simultaneousGroupId(
    state: Pick<RoadsAndBoatsProjectedState, 'machineState' | 'oneAtATime' | 'turn'>
): string | undefined {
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
