import {
    firstToPlay,
    isAsked,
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
    const { playerId, phase, waitingFor } = player
    if (state.activePlayerIds.includes(playerId)) {
        if (isAtWork(state, player)) return Doing.Working
        if (isAsked(state, player)) return Doing.Answering
    }
    const isWaiting = state.oneAtATime
        ? phase === firstToPlay(state)?.phase
        : isPaused(state, playerId) || waitingFor.length > 0
    return isWaiting ? Doing.Waiting : Doing.Done
}
