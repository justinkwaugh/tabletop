import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { RailroadId } from '../maps/types.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { Payout, payShareholders } from '../model/payouts.js'

export type RailroadDividend = Type.Static<typeof RailroadDividend>
export const RailroadDividend = Type.Object({
    railroadId: Type.Enum(RailroadId),
    perShare: Type.Number()
})

export type PayDividendsMetadata = Type.Static<typeof PayDividendsMetadata>
export const PayDividendsMetadata = Type.Object({
    dividendNumber: Type.Number(),
    rates: Type.Array(RailroadDividend),
    payouts: Type.Array(Payout)
})

export type PayDividends = Type.Static<typeof PayDividends>
export const PayDividends = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.PayDividends),
            metadata: Type.Optional(PayDividendsMetadata)
        })
    ])
)

export const PayDividendsValidator = Compile(PayDividends)

export function isPayDividends(action?: GameAction): action is PayDividends {
    return action?.type === ActionType.PayDividends
}

// A Pay Dividends card, played or drawn, before the eighth: every share a player holds pays
// its railroad's income divided by five, rounded up, from the bank. Treasuries are untouched.
export class HydratedPayDividends
    extends HydratableAction<typeof PayDividends>
    implements PayDividends
{
    declare type: ActionType.PayDividends
    declare metadata?: PayDividendsMetadata

    constructor(data: PayDividends) {
        super(data, PayDividendsValidator)
    }

    apply(state: HydratedPrairieGameState, _context?: MachineContext) {
        assert(state.cardInPlay?.kind === CardKind.PayDividends, 'No Pay Dividends card is in play')
        assert(!state.isFinalPayoffNext(), 'The eighth Pay Dividends card pays the final payoff')
        const rates = state.openRailroads().map((railroadId) => ({
            railroadId,
            perShare: state.dividendPerShare(railroadId)
        }))
        const payouts = payShareholders(state, rates)
        state.dividendsPlayed += 1
        this.metadata = { dividendNumber: state.dividendsPlayed, rates, payouts }
    }
}
