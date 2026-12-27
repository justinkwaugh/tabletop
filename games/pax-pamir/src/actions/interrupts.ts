import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    Visibility,
    assert,
    assertExists,
    type MachineContext
} from '@tabletop/common'
import { Empire } from '../components/empires.js'
import { Capability } from '../components/khyberKnives.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedPaxGameState } from '../model/gameState.js'
import { SpecialPlan } from '../model/held.js'
import { SUPPLY_RAID_COST, forfeit, orderProblem } from '../model/interrupts.js'
import { paymentsOf, rightmostDue } from '../model/market.js'
import { SpyPlace } from '../model/pieces.js'
import { StandingOrder } from '../model/playerState.js'
import { TaskKind } from '../model/tasks.js'
import { EffectsMetadata, PlayerAction, affairsOf, assertNoProblem, plain } from './shared.js'

// What a player tells a capability to do until they say otherwise, at any time and for their eyes
// alone. It does not supersede their last order: a client cannot replay history it sees in part.
export type OrderCapability = Type.Static<typeof OrderCapability>
export const OrderCapability = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.OrderCapability),
            playerId: Type.String(),
            outOfTurn: Type.Literal(true),
            capability: Visibility.protect(Type.Enum(Capability), {
                policy: Visibility.Policy.Actor
            }),
            order: Visibility.protect(Type.Enum(StandingOrder), {
                policy: Visibility.Policy.Actor
            })
        })
    ])
)

const OrderCapabilityValidator = Compile(OrderCapability)

export function isOrderCapability(action?: GameAction): action is OrderCapability {
    return action?.type === ActionType.OrderCapability
}

export class HydratedOrderCapability
    extends HydratableAction<typeof OrderCapability>
    implements OrderCapability
{
    declare type: ActionType.OrderCapability
    declare playerId: string
    declare outOfTurn: true
    declare capability: Capability
    declare order: StandingOrder

    constructor(data: OrderCapability) {
        super(data, OrderCapabilityValidator)
    }

    apply(state: HydratedPaxGameState) {
        assertNoProblem(orderProblem(state, this.playerId, this.capability, this.order))
        state.getPlayerState(this.playerId).giveOrder(this.capability, this.order)
    }
}

export type AnswerPlanMetadata = Type.Static<typeof AnswerPlanMetadata>
export const AnswerPlanMetadata = Type.Object({
    capability: Type.Enum(Capability),
    plan: SpecialPlan,
    // The one the planning player is loyal to.
    empire: Type.Enum(Empire),
    effects: EffectsMetadata.properties.effects
})

// Supply Raid and Man on the Inside: stop what another player is about to do, or let it pass.
export type AnswerPlan = Type.Static<typeof AnswerPlan>
export const AnswerPlan = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.AnswerPlan),
            playerId: Type.String(),
            stopped: Type.Boolean(),
            // For Supply Raid, the market card that takes the last rupee, where two stand level for it.
            payeeId: Type.Optional(Type.Integer()),
            // For Man on the Inside, the spy that goes home.
            spy: Type.Optional(SpyPlace),
            metadata: Type.Optional(AnswerPlanMetadata)
        })
    ])
)

const AnswerPlanValidator = Compile(AnswerPlan)

export function isAnswerPlan(action?: GameAction): action is AnswerPlan {
    return action?.type === ActionType.AnswerPlan
}

export class HydratedAnswerPlan extends HydratableAction<typeof AnswerPlan> implements AnswerPlan {
    declare type: ActionType.AnswerPlan
    declare playerId: string
    declare stopped: boolean
    declare payeeId?: number
    declare spy?: SpyPlace
    declare metadata?: AnswerPlanMetadata

    constructor(data: AnswerPlan) {
        super(data, AnswerPlanValidator)
    }

    apply(state: HydratedPaxGameState, context?: MachineContext) {
        const [task] = state.tasks
        const held = plain(state.held)
        assert(
            task?.kind === TaskKind.Interrupt && task.playerId === this.playerId,
            'There is nothing for you to stop'
        )
        assertExists(held, 'Somebody’s plan is waiting')
        const { capability } = task
        const affairs = affairsOf(state, context)
        affairs.done(task)
        if (this.stopped) {
            this.payFor(state, affairs, capability)
            forfeit(affairs, held)
            state.held = undefined
        }
        this.metadata = {
            capability,
            plan: held,
            empire: state.getPlayerState(held.playerId).empire(),
            effects: affairs.settle()
        }
    }

    private payFor(
        state: HydratedPaxGameState,
        affairs: ReturnType<typeof affairsOf>,
        capability: Capability
    ) {
        if (capability === Capability.SupplyRaid) {
            affairs.payMarket(
                state.getPlayerState(this.playerId),
                paymentsOf(rightmostDue(state.market, SUPPLY_RAID_COST), this.payeeId)
            )
            return
        }
        assertExists(this.spy, 'Choose the spy that goes home')
        state.removeSpy(this.spy.cardId, this.playerId, this.spy.post)
    }
}
