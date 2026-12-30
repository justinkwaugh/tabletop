import * as Type from 'typebox'
import { GameAction } from '../engine/gameAction.js'

export const MAX_PLANNED_STEPS = 50
/** With room to finish, for a plan that is full of other Actions. */
export const MAX_PLAN_LENGTH = MAX_PLANNED_STEPS + 4
export const MAX_PLAN_BYTES = 32 * 1024

/**
 * Actions a Player has planned ahead, first to last. The host keeps the plan apart from the Game
 * and shows it to nobody else.
 */
export type PlayerPlan = Type.Static<typeof PlayerPlan>
export const PlayerPlan = Type.Object({
    playerId: Type.String(),
    revision: Type.Integer({ minimum: 0 }),
    steps: Type.Array(GameAction)
})

export type PlanEdit = {
    readonly expectedRevision: number
    readonly steps: readonly GameAction[]
}

/** `conflict` when the edit was not applied, with the plan as it stands. */
export type PlanEditResult = { plan: PlayerPlan; conflict: boolean }
