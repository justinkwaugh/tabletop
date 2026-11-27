import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assertExists } from '@tabletop/common'
import { RailroadId } from '../components/railroads.js'
import { ActionType } from '../definition/actions.js'
import { DividendPayout, payShareholders } from '../model/dividends.js'
import { chicagoDividendPerShare } from '../model/economy.js'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { railroadIncome } from '../model/network.js'

export type PayChicagoDividendMetadata = Type.Static<typeof PayChicagoDividendMetadata>
export const PayChicagoDividendMetadata = Type.Object({
    railroadId: Type.Enum(RailroadId),
    income: Type.Integer({ minimum: 0 }),
    perShare: Type.Integer({ minimum: 0 }),
    payouts: Type.Array(DividendPayout)
})

export type PayChicagoDividend = Type.Static<typeof PayChicagoDividend>
export const PayChicagoDividend = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.PayChicagoDividend),
            metadata: Type.Optional(PayChicagoDividendMetadata)
        })
    ])
)

export const PayChicagoDividendValidator = Compile(PayChicagoDividend)

export function isPayChicagoDividend(action?: GameAction): action is PayChicagoDividend {
    return action?.type === ActionType.PayChicagoDividend
}

export class HydratedPayChicagoDividend
    extends HydratableAction<typeof PayChicagoDividend>
    implements PayChicagoDividend
{
    declare type: ActionType.PayChicagoDividend
    declare metadata?: PayChicagoDividendMetadata

    constructor(data: PayChicagoDividend) {
        super(data, PayChicagoDividendValidator)
    }

    // Chicago Dividend: every railroad that enters Chicago pays its shareholders its income
    // divided by its shares sold, rounded down, once its Expansion ends (rulings: when the
    // Chicago Dividend and the Wabash opening happen).
    apply(state: HydratedWabashGameState, _context?: MachineContext) {
        const railroadId = state.chicagoDividendRailroadId
        assertExists(railroadId, 'No railroad has entered Chicago')
        const perShare = chicagoDividendPerShare(state, railroadId)
        const payouts = payShareholders(state, railroadId, perShare)
        state.chicagoDividendRailroadId = undefined
        this.metadata = {
            railroadId,
            income: railroadIncome(state, railroadId),
            perShare,
            payouts
        }
    }
}
