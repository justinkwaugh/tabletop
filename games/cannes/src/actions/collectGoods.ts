import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assertExists, GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { Good } from '../components/goods.js'
import { TileId } from '../components/tiles.js'

export type Delivery = Type.Static<typeof Delivery>
export const Delivery = Type.Object({
    tileId: TileId,
    good: Type.Enum(Good),
    amount: Type.Integer({ minimum: 1 })
})

export type CollectedGoods = Type.Static<typeof CollectedGoods>
export const CollectedGoods = Type.Object({
    playerId: Type.String(),
    deliveries: Type.Array(Delivery)
})

// Every supplier the player reaches hands over its goods. Taking them never costs anything, since
// what does not fit the schedule is thrown away only when the turn ends.
export type CollectGoods = Type.Static<typeof CollectGoods>
export const CollectGoods = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.CollectGoods),
            metadata: Type.Optional(CollectedGoods)
        })
    ])
)

const CollectGoodsValidator = Compile(CollectGoods)

export function isCollectGoods(action?: GameAction): action is CollectGoods {
    return action?.type === ActionType.CollectGoods
}

export class HydratedCollectGoods
    extends HydratableAction<typeof CollectGoods>
    implements CollectGoods
{
    declare type: ActionType.CollectGoods
    declare metadata?: CollectedGoods

    constructor(data: CollectGoods) {
        super(data, CollectGoodsValidator)
    }

    apply(state: HydratedCannesGameState) {
        const player = state.turnHolder()
        const deliveries = state.waitingSuppliers(player.playerId).map(({ tile }) => {
            assertExists(tile.supply, 'Only suppliers deliver')
            return { tileId: tile.id, ...tile.supply }
        })
        for (const { tileId, good, amount } of deliveries) {
            player.gain({ [good]: amount })
            state.turn.supplied.push(tileId)
        }
        this.metadata = { playerId: player.playerId, deliveries }
    }
}
