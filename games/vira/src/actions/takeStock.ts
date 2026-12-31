import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedViraGameState } from '../model/gameState.js'

export type TakeStockResult = Type.Static<typeof TakeStockResult>
export const TakeStockResult = Type.Object({
    declarerId: Type.String(),
    // Gask 0: the declarer discarded their whole hand first.
    discardedHand: Type.Boolean()
})

// Vira: the declarer picks up the whole stock, unseen by the others.
export type TakeStock = Type.Static<typeof TakeStock>
export const TakeStock = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.TakeStock),
            revealsInfo: Type.Literal(true),
            metadata: Type.Optional(TakeStockResult)
        })
    ])
)

export const TakeStockValidator = Compile(TakeStock)

export function isTakeStock(action?: GameAction): action is TakeStock {
    return action?.type === ActionType.TakeStock
}

export class HydratedTakeStock extends HydratableAction<typeof TakeStock> implements TakeStock {
    declare type: ActionType.TakeStock
    declare revealsInfo: true
    declare metadata?: TakeStockResult

    constructor(data: TakeStock) {
        super(data, TakeStockValidator)
    }

    apply(state: HydratedViraGameState) {
        this.metadata = state.takeStock()
    }
}
