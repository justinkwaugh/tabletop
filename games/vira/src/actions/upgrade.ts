import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ContractBid, sameBid } from '../components/contracts.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedViraGameState } from '../model/gameState.js'

export type UpgradeResult = Type.Static<typeof UpgradeResult>
export const UpgradeResult = Type.Object({
    // Whether the declarer kept the bid they won.
    kept: Type.Boolean()
})

// Gallardo: the declarer upgrades a won solo or köpmisär to a higher contract of its type, or keeps
// it by choosing the bid they won.
export type Upgrade = Type.Static<typeof Upgrade>
export const Upgrade = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Upgrade),
            playerId: Type.String(),
            bid: ContractBid,
            metadata: Type.Optional(UpgradeResult)
        })
    ])
)

export const UpgradeValidator = Compile(Upgrade)

export function isUpgrade(action?: GameAction): action is Upgrade {
    return action?.type === ActionType.Upgrade
}

export class HydratedUpgrade extends HydratableAction<typeof Upgrade> implements Upgrade {
    declare type: ActionType.Upgrade
    declare playerId: string
    declare bid: ContractBid
    declare metadata?: UpgradeResult

    constructor(data: Upgrade) {
        super(data, UpgradeValidator)
    }

    apply(state: HydratedViraGameState) {
        const kept = sameBid(state.currentBid(), this.bid)
        state.upgrade(this.playerId, this.bid)
        this.metadata = { kept }
    }
}
