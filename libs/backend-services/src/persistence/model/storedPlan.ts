import { Type, type Static } from 'typebox'
import type { GameAction } from '@tabletop/common'

/**
 * The Players who wait while the host plays their plans, and for each whose plan has something to
 * do when that is due. `fails` when that is to hand the turn back, for the next planned Action no
 * longer works. Kept on the game document, but never part of a Game.
 */
export type WaitingPlans = Static<typeof WaitingPlans>
export const WaitingPlans = Type.Record(
    Type.String(),
    Type.Object({
        dueAt: Type.Optional(Type.Integer()),
        fails: Type.Optional(Type.Literal(true))
    })
)

export const NO_WAITING_PLANS: WaitingPlans = Object.freeze({})

export type StoredPlan = {
    userId: string
    revision: number
    steps: GameAction[]
}
