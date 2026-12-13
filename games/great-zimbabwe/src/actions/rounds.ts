import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZimbabweGameState } from '../model/gameState.js'
import { Standing, standings } from '../model/requirements.js'
import { Revenue, collectRevenues, compareMythologies } from '../model/rounds.js'

export type CollectRevenuesMetadata = Type.Static<typeof CollectRevenuesMetadata>
export const CollectRevenuesMetadata = Type.Object({
    revenues: Type.Array(Revenue)
})

export type CollectRevenues = Type.Static<typeof CollectRevenues>
export const CollectRevenues = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.CollectRevenues),
            metadata: Type.Optional(CollectRevenuesMetadata)
        })
    ])
)

export const CollectRevenuesValidator = Compile(CollectRevenues)

export function isCollectRevenues(action?: GameAction): action is CollectRevenues {
    return action?.type === ActionType.CollectRevenues
}

export class HydratedCollectRevenues
    extends HydratableAction<typeof CollectRevenues>
    implements CollectRevenues
{
    declare type: ActionType.CollectRevenues
    declare metadata?: CollectRevenuesMetadata

    constructor(data: CollectRevenues) {
        super(data, CollectRevenuesValidator)
    }

    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        this.metadata = { revenues: collectRevenues(state) }
    }
}

export type CompareMythologiesMetadata = Type.Static<typeof CompareMythologiesMetadata>
export const CompareMythologiesMetadata = Type.Object({
    standings: Type.Array(Standing),
    winnerId: Type.Optional(Type.String())
})

export type CompareMythologies = Type.Static<typeof CompareMythologies>
export const CompareMythologies = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.CompareMythologies),
            metadata: Type.Optional(CompareMythologiesMetadata)
        })
    ])
)

export const CompareMythologiesValidator = Compile(CompareMythologies)

export function isCompareMythologies(action?: GameAction): action is CompareMythologies {
    return action?.type === ActionType.CompareMythologies
}

export class HydratedCompareMythologies
    extends HydratableAction<typeof CompareMythologies>
    implements CompareMythologies
{
    declare type: ActionType.CompareMythologies
    declare metadata?: CompareMythologiesMetadata

    constructor(data: CompareMythologies) {
        super(data, CompareMythologiesValidator)
    }

    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        const table = standings(state)
        const winnerId = compareMythologies(state)
        this.metadata = { standings: table, ...(winnerId !== undefined ? { winnerId } : {}) }
    }
}
