import { PlanStanding } from '@tabletop/common'
import type { HydratedRoadsAndBoatsGameState, RoadsAndBoatsProjectedState } from './gameState.js'
import { canAnswer } from './order.js'
import { MachineState } from '../definition/states.js'
import { Phase, canPlanIn } from './phases.js'
import type { HydratedRoadsAndBoatsPlayerState } from './playerState.js'
import { canLayOn } from './wonder.js'

type State = HydratedRoadsAndBoatsGameState
type Player = HydratedRoadsAndBoatsPlayerState

export function activeWhilePlanning(state: State, planner: Player): string[] {
    const hasWork =
        planner.phase === Phase.Wonder ? isAtWonder(state, planner) : canPlanIn(planner.phase)
    const acts = hasWork || canAnswer(state, planner)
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
    planner.acceptsOrder = planner.phase !== Phase.Wonder
    planner.stopWaiting()
    state.calls = []
    state.activePlayerIds = activeWhilePlanning(state, planner)
    state.machineState = machineStateWhilePlanning(state, planner)
}

export function machineStateWhilePlanning(state: State, planner: Player): MachineState {
    return isAtWonder(state, planner) ? MachineState.BuildingWonder : MachineState.Working
}

// Whoever has planned a brick says when they are done, even with nothing left to pay with. Whoever
// has let the order stand decides on bricks when their turn comes.
function isAtWonder(state: State, planner: Player): boolean {
    const { phase, skipsWonder, bricksBought, acceptsOrder } = planner
    if (phase !== Phase.Wonder || skipsWonder) return false
    return bricksBought > 0 || (!acceptsOrder && canLayOn(state, planner))
}

export function amongOthers<T extends RoadsAndBoatsProjectedState>(state: T): Omit<T, 'planner'> {
    const { planner: _planner, ...rest } = state
    return rest
}
