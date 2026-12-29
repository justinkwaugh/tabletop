import {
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

export function doingOf(
    state: HydratedRoadsAndBoatsGameState,
    player: HydratedRoadsAndBoatsPlayerState
): Doing {
    const { playerId, phase, isWaiting } = player
    if (state.activePlayerIds.includes(playerId)) {
        if (isAtWork(state, player)) return Doing.Working
        if (canAnswer(state, player)) return Doing.Answering
    }
    const waits = state.oneAtATime
        ? phase === firstToPlay(state)?.phase
        : isPaused(state, playerId) || isWaiting
    return waits ? Doing.Waiting : Doing.Done
}
