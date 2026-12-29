import {
    ActionSource,
    PlanningRole,
    foreseePlan,
    type GameAction,
    type PlanContext
} from '@tabletop/common'
import type {
    HydratedRoadsAndBoatsGameState,
    RoadsAndBoatsProjectedState
} from '@tabletop/roads-and-boats'

type Planner = Omit<
    PlanContext<RoadsAndBoatsProjectedState, HydratedRoadsAndBoatsGameState>,
    'state'
>

export type FailedPlan = {
    /** What was played, latest first, each with the position before it. */
    readonly played: Iterable<{
        readonly action: GameAction
        readonly before: RoadsAndBoatsProjectedState
    }>
    readonly steps: readonly GameAction[]
    readonly failed: GameAction
}

// What somebody else did that a planned Action no longer works after: the last without which it
// still would. It goes back no further than to where the plan began.
export function spoilerOf(
    planner: Planner,
    { played, steps, failed }: FailedPlan
): GameAction | undefined {
    const { playerId } = planner
    const { planning } = planner.engine.runtime
    let plan = steps.slice(0, steps.findIndex(({ id }) => id === failed.id) + 1)
    for (const { action, before } of played) {
        const isOwn = action.playerId === playerId
        const role = planning?.planningRole(action)
        if (isOwn && role === PlanningRole.Starts) return undefined
        if (action.source !== ActionSource.User || role !== undefined) continue
        if (isOwn) {
            if (planning?.canPlan(action)) plan = [action, ...plan]
            continue
        }
        const foreseen = foreseePlan({ ...planner, state: before }, plan)
        if (foreseen?.outcomes.some(({ step }) => step.id === failed.id)) return action
    }
    return undefined
}
