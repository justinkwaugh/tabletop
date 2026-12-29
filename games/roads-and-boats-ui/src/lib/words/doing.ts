import {
    MachineState,
    Phase,
    canAnswer,
    firstToPlay,
    isAtWork,
    isPaused,
    type HydratedRoadsAndBoatsGameState,
    type HydratedRoadsAndBoatsPlayerState
} from '@tabletop/roads-and-boats'

export enum Doing {
    Working = 'working',
    Answering = 'answering',
    Waiting = 'waiting',
    Done = 'done'
}

// Where a player plans, the others are still at the work that everybody does at the same time.
export function stageOfOthers({
    planner,
    machineState
}: Pick<HydratedRoadsAndBoatsGameState, 'machineState' | 'planner'>): MachineState {
    return planner === undefined ? machineState : MachineState.Working
}

export function doingOf(
    state: HydratedRoadsAndBoatsGameState,
    player: HydratedRoadsAndBoatsPlayerState
): Doing {
    const { playerId, phase, isWaiting } = player
    if (state.activePlayerIds.includes(playerId)) {
        if (isAtWork(state, player)) return Doing.Working
        if (canAnswer(state, player)) return Doing.Answering
    }
    // At the wonder nobody can tell a player who has planned bricks from one who has not.
    const waits = state.oneAtATime
        ? phase === firstToPlay(state)?.phase
        : isPaused(state, playerId) || (isWaiting && phase !== Phase.Wonder)
    return waits ? Doing.Waiting : Doing.Done
}
