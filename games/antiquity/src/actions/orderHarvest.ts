import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedAntiquityGameState } from '../model/gameState.js'
import { harvestOrderProblem } from '../model/harvest.js'
import { HexId } from '../model/hexes.js'
import { PlayerAction, assertNoProblem } from './shared.js'

// The harvest only follows it, so it can be given at any time (ADR 0007).
export type OrderHarvest = Type.Static<typeof OrderHarvest>
export const OrderHarvest = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.OrderHarvest),
            producerId: Type.String(),
            order: Type.Array(HexId),
            outOfTurn: Type.Literal(true),
            supersedable: Type.Literal(true),
            supersessionScope: Type.Literal('producerId')
        })
    ])
)

const OrderHarvestValidator = Compile(OrderHarvest)

export function isOrderHarvest(action?: GameAction): action is OrderHarvest {
    return action?.type === ActionType.OrderHarvest
}

export class HydratedOrderHarvest
    extends HydratableAction<typeof OrderHarvest>
    implements OrderHarvest
{
    declare type: ActionType.OrderHarvest
    declare playerId: string
    declare producerId: string
    declare order: HexId[]
    declare outOfTurn: true
    declare supersedable: true
    declare supersessionScope: 'producerId'

    constructor(data: OrderHarvest) {
        super(data, OrderHarvestValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const producer = state.countryside.producer(this.producerId)
        assertNoProblem(harvestOrderProblem(producer, this.playerId, this.order))
        producer.order = this.order.length > 0 ? [...this.order] : undefined
    }
}
