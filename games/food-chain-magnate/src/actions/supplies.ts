import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, Point, assert } from '@tabletop/common'
import { EmployeeType, employeeDefinition } from '../components/employees.js'
import { DRINKS, Good, Goods, addGoods, noGoods } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import { ActionType } from '../definition/actions.js'
import { Board } from '../model/board.js'
import { WorkStep, type HydratedFoodChainGameState } from '../model/gameState.js'
import { reachMilestone } from '../model/milestones.js'
import {
    buyerRange,
    buyingOf,
    drinksFrom,
    drinksPerSource,
    flightProblem,
    roadRouteProblem,
    routeBuyer,
    routeDrinksPerSource,
    sourcesAlong,
    sourcesUnder
} from '../model/supplies.js'
import {
    MilestonesReached,
    PlayerAction,
    UntrainedHires,
    WorkedBy,
    assertNoProblem,
    enterStepAfterTraining,
    rulesIn,
    spendAction,
    milestonesSince
} from './shared.js'

export const Order = Type.Object({
    employeeId: Type.String(),
    good: Type.Enum(Good)
})
export type Order = Type.Static<typeof Order>

export type ProduceMetadata = Type.Static<typeof ProduceMetadata>
export const ProduceMetadata = Type.Object({
    gained: Goods,
    milestones: MilestonesReached,
    untrained: UntrainedHires,
    by: WorkedBy
})

export type Produce = Type.Static<typeof Produce>
export const Produce = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Produce),
            playerId: Type.String(),
            orders: Type.Array(Order, { minItems: 1 }),
            metadata: Type.Optional(ProduceMetadata)
        })
    ])
)

export const ProduceValidator = Compile(Produce)

export function isProduce(action?: GameAction): action is Produce {
    return action?.type === ActionType.Produce
}

export class HydratedProduce extends HydratableAction<typeof Produce> implements Produce {
    declare type: ActionType.Produce
    declare playerId: string
    declare orders: Order[]
    declare metadata?: ProduceMetadata

    constructor(data: Produce) {
        super(data, ProduceValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        const { turn, untrained } = enterStepAfterTraining(state, this.playerId, WorkStep.Supplies)
        const player = state.getPlayerState(this.playerId)
        const held = [...player.milestones]
        const rules = rulesIn(context)
        const gained = noGoods()
        for (const order of this.orders) {
            const definition = employeeDefinition(player.employee(order.employeeId).type)
            spendAction(state, player, turn, order.employeeId)
            if (definition.produces) {
                assert(
                    definition.produces.goods.includes(order.good),
                    'That cook does not make that'
                )
                gained[order.good] += definition.produces.amount
                continue
            }
            const buying = definition.buys
            assert(buying !== undefined && 'anyDrink' in buying, 'That employee fetches nothing')
            assert(DRINKS.includes(order.good), 'An errand boy can fetch only drinks')
            gained[order.good] += drinksPerSource(player, buying.anyDrink)
        }
        addGoods(player.goods, gained)
        if (gained.burger > 0) reachMilestone(state, player, MilestoneId.FirstBurgerProduced, rules)
        if (gained.pizza > 0) reachMilestone(state, player, MilestoneId.FirstPizzaProduced, rules)
        const by = this.orders.map((order) => player.employee(order.employeeId).type)
        this.metadata = { gained, milestones: milestonesSince(player, held), untrained, by }
    }
}

export type CollectDrinksMetadata = Type.Static<typeof CollectDrinksMetadata>
export const CollectDrinksMetadata = Type.Object({
    gained: Goods,
    milestones: Type.Optional(MilestonesReached),
    untrained: UntrainedHires,
    by: WorkedBy
})

export type CollectDrinks = Type.Static<typeof CollectDrinks>
export const CollectDrinks = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.CollectDrinks),
            playerId: Type.String(),
            employeeId: Type.String(),
            // The road squares driven, in order, for a buyer who keeps to the roads.
            road: Type.Optional(Type.Array(Point, { minItems: 1 })),
            // The tiles flown over, in order and counted in tiles, for a pilot.
            flight: Type.Optional(Type.Array(Point, { minItems: 1 })),
            metadata: Type.Optional(CollectDrinksMetadata)
        })
    ])
)

export const CollectDrinksValidator = Compile(CollectDrinks)

export function isCollectDrinks(action?: GameAction): action is CollectDrinks {
    return action?.type === ActionType.CollectDrinks
}

export class HydratedCollectDrinks
    extends HydratableAction<typeof CollectDrinks>
    implements CollectDrinks
{
    declare type: ActionType.CollectDrinks
    declare playerId: string
    declare employeeId: string
    declare road?: Point[]
    declare flight?: Point[]
    declare metadata?: CollectDrinksMetadata

    constructor(data: CollectDrinks) {
        super(data, CollectDrinksValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        const { turn, untrained } = enterStepAfterTraining(state, this.playerId, WorkStep.Supplies)
        const player = state.getPlayerState(this.playerId)
        const held = [...player.milestones]
        const buyer = routeBuyer(buyingOf(player, this.employeeId))
        assert(buyer !== undefined, 'That employee drives no route')
        const board = new Board(state)
        const range = buyerRange(player, buyer)
        // A cart operator is used by setting out, and brings double from the first source on
        // (the designer on the forum, 2019).
        if (player.employee(this.employeeId).type === EmployeeType.CartOperator) {
            reachMilestone(state, player, MilestoneId.FirstCartOperatorUsed, rulesIn(context))
        }
        const each = routeDrinksPerSource(player, buyer.perSource)
        let gained: Goods
        if (buyer.byAir) {
            assert(
                this.flight !== undefined && !this.road,
                'A pilot must fly over tiles, not along roads'
            )
            const problem = flightProblem(state, board, this.playerId, range, this.flight)
            assertNoProblem(problem)
            gained = drinksFrom(sourcesUnder(board, this.flight), each)
        } else {
            assert(this.road !== undefined && !this.flight, 'This buyer must keep to the roads')
            const problem = roadRouteProblem(state, board, this.playerId, range, this.road)
            assertNoProblem(problem)
            gained = drinksFrom(sourcesAlong(board, this.road), each)
        }
        spendAction(state, player, turn, this.employeeId)
        addGoods(player.goods, gained)
        const by = [player.employee(this.employeeId).type]
        this.metadata = { gained, milestones: milestonesSince(player, held), untrained, by }
    }
}
