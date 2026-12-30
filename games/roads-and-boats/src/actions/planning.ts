import { HydratableAction, PlanStanding, assert, type GameAction } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import { PLANNED_PHASES } from '../model/phases.js'
import { PlayerAction, actInPhase, actingPlayer } from './shared.js'

export type PlanAheadDetails = Type.Static<typeof PlanAheadDetails>
export const PlanAheadDetails = Type.Object({ acceptedOrder: Type.Boolean() })

export type PlanAhead = Type.Static<typeof PlanAhead>
export const PlanAhead = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlanAhead),
            goesOn: Type.Optional(Type.Literal(true)),
            metadata: Type.Optional(PlanAheadDetails)
        })
    ])
)

const PlanAheadValidator = Compile(PlanAhead)

export function isPlanAhead(action?: GameAction): action is PlanAhead {
    return action?.type === ActionType.PlanAhead
}

export class HydratedPlanAhead extends HydratableAction<typeof PlanAhead> implements PlanAhead {
    declare type: ActionType.PlanAhead
    declare playerId: string
    declare goesOn?: true
    declare metadata?: PlanAheadDetails

    constructor(data: PlanAhead) {
        super(data, PlanAheadValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        assert(state.playsTogether, 'There is nobody to play on beside')
        const { acceptsOrder, plansAhead } = state.getPlayerState(this.playerId)
        assert(plansAhead !== PlanStanding.Waits, 'The player already waits for their plan')
        const player = actInPhase(state, this.playerId, ...PLANNED_PHASES)
        player.plansAhead = PlanStanding.Waits
        player.stopWaiting()
        this.metadata = { acceptedOrder: !acceptsOrder }
    }
}

export type EndPlan = Type.Static<typeof EndPlan>
export const EndPlan = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.EndPlan),
            failed: Type.Optional(Type.Literal(true))
        })
    ])
)

const EndPlanValidator = Compile(EndPlan)

export function isEndPlan(action?: GameAction): action is EndPlan {
    return action?.type === ActionType.EndPlan
}

export class HydratedEndPlan extends HydratableAction<typeof EndPlan> implements EndPlan {
    declare type: ActionType.EndPlan
    declare playerId: string
    declare failed?: true

    constructor(data: EndPlan) {
        super(data, EndPlanValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        const player = actingPlayer(
            state,
            this.playerId,
            MachineState.Working,
            MachineState.BuildingWonder
        )
        assert(player.plansAhead === PlanStanding.Waits, 'There is no plan to end')
        player.plansAhead = PlanStanding.CalledBack
        // The phase stays open for the player to see what became of the plan.
        if (this.failed) player.begun = true
    }
}
