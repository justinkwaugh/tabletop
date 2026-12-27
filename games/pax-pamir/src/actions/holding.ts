import { Compile } from 'typebox/compile'
import * as Value from 'typebox/value'
import { assert, type MachineContext } from '@tabletop/common'
import { HydratedPaxGameState } from '../model/gameState.js'
import { SpecialPlan } from '../model/held.js'
import { interruptOf, interrupter } from '../model/interrupts.js'
import { TaskKind } from '../model/tasks.js'

const SpecialPlanValidator = Compile(SpecialPlan)

// A special action that another player may stop.
export interface HoldableAction {
    heldUp?: true
    metadata?: unknown
    dehydrate(): unknown
    carryOut(state: HydratedPaxGameState, context?: MachineContext): void
}

// The plan alone, without what the game records about the action.
function planOf(action: HoldableAction): SpecialPlan {
    const plan: unknown = Value.Clean(SpecialPlan, action.dehydrate())
    assert(SpecialPlanValidator.Check(plan), 'That is no special action')
    return plan
}

// Carries an action out, or sets it aside with nothing paid yet while a player who asked for it
// decides whether to stop it. The plan comes back as the same action once they let it pass.
export function applyUnlessHeld(
    action: HoldableAction,
    state: HydratedPaxGameState,
    context?: MachineContext
) {
    // Only the game says that an action waited, never whoever submits it.
    delete action.heldUp
    if (state.held) {
        state.held = undefined
        action.carryOut(state, context)
        return
    }
    const plan = planOf(action)
    const playerId = interrupter(state, plan)
    if (playerId === undefined) {
        action.carryOut(state, context)
        return
    }
    // Nobody is asked about a plan that cannot be carried out.
    action.carryOut(new HydratedPaxGameState(state.dehydrate()), context)
    delete action.metadata
    action.heldUp = true
    state.held = plan
    state.tasks.push({ kind: TaskKind.Interrupt, playerId, capability: interruptOf(plan) })
}
