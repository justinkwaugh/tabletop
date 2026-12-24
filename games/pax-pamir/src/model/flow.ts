import { MachineState } from '../definition/states.js'
import type { HydratedPaxGameState } from './gameState.js'
import { TaskKind } from './tasks.js'

const STATE_OF_TASK: Record<TaskKind, MachineState> = {
    [TaskKind.Place]: MachineState.PlacingUnits,
    [TaskKind.PlaceGift]: MachineState.PlacingUnits,
    [TaskKind.Debt]: MachineState.PayingDebt,
    // Settled as soon as it comes up, so it is never waited on.
    [TaskKind.Investment]: MachineState.Acting,
    [TaskKind.Recall]: MachineState.Acting,
    [TaskKind.Overthrow]: MachineState.Overthrown,
    [TaskKind.Rupee]: MachineState.TakingRupee,
    [TaskKind.Keep]: MachineState.KeepingCards,
    [TaskKind.Shed]: MachineState.SheddingHand,
    [TaskKind.Trim]: MachineState.TrimmingTableau,
    [TaskKind.Answer]: MachineState.Answering
}

// Where the game stands once an action has settled all it could.
export function nextState(state: HydratedPaxGameState): MachineState {
    if (state.finale !== undefined) return MachineState.EndOfGame
    if (state.topple !== undefined) return MachineState.ResolvingTopple
    const [task] = state.tasks
    if (task !== undefined) return STATE_OF_TASK[task.kind]
    return state.turn.ended ? MachineState.CleaningUp : MachineState.Acting
}

export function waitingPlayer(state: HydratedPaxGameState): string | undefined {
    const [task] = state.tasks
    if (task !== undefined && 'playerId' in task) return task.playerId
    return state.turnPlayerId()
}
