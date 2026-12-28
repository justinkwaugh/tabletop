import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'

const ANSWERS: readonly ActionType[] = [
    ActionType.AcceptTrade,
    ActionType.DeclineTrade,
    ActionType.AcceptExchange,
    ActionType.DeclineExchange
]

export function simultaneousGroupId(
    state: HydratedRoadsAndBoatsGameState,
    type: ActionType
): string | undefined {
    if (state.oneAtATime || ANSWERS.includes(type)) return undefined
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
