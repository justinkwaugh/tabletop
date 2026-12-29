import { PlanStanding } from '@tabletop/common'
import type { HydratedRoadsAndBoatsGameState, RoadsAndBoatsProjectedState } from './gameState.js'
import { canAnswer } from './order.js'
import { canPlanIn } from './phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from './playerState.js'

type State = HydratedRoadsAndBoatsGameState
type Player = HydratedRoadsAndBoatsPlayerState

export function activeWhilePlanning(state: State, planner: Player): string[] {
    const acts = canPlanIn(planner.phase) || canAnswer(state, planner)
    return state.turnManager.turnOrder.filter((playerId) =>
        playerId === planner.playerId ? acts : state.activePlayerIds.includes(playerId)
    )
}

// The position as it stands, for one player to play the rest of the turn in as if everybody else
// were done.
export function startPlanning(state: State, plannerId: string) {
    const planner = state.getPlayerState(plannerId)
    state.planner = plannerId
    planner.plansAhead = PlanStanding.CalledBack
    planner.acceptsOrder = true
    planner.stopWaiting()
    state.calls = []
    state.activePlayerIds = activeWhilePlanning(state, planner)
}

export function amongOthers<T extends RoadsAndBoatsProjectedState>(state: T): Omit<T, 'planner'> {
    const { planner: _planner, ...rest } = state
    return rest
}
