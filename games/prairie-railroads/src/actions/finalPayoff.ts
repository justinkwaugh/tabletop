import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { Payout, payShareholders } from '../model/payouts.js'
import { RailroadDividend } from './payDividends.js'

// What ended the game: the eighth Pay Dividends card, or a turn player with no card to play
// and nothing left to draw.
export enum GameEnd {
    EighthPayDividends = 'EighthPayDividends',
    OutOfCards = 'OutOfCards'
}

export type FinalPayoffMetadata = Type.Static<typeof FinalPayoffMetadata>
export const FinalPayoffMetadata = Type.Object({
    end: Type.Enum(GameEnd),
    rates: Type.Array(RailroadDividend),
    payouts: Type.Array(Payout)
})

export type FinalPayoff = Type.Static<typeof FinalPayoff>
export const FinalPayoff = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.FinalPayoff),
            metadata: Type.Optional(FinalPayoffMetadata)
        })
    ])
)

export const FinalPayoffValidator = Compile(FinalPayoff)

export function isFinalPayoff(action?: GameAction): action is FinalPayoff {
    return action?.type === ActionType.FinalPayoff
}

// The game ends when the eighth Pay Dividends card is played, personal or drawn, which pays
// no dividend, or at the start of a turn whose player holds no cards when the Draw deck is
// empty. Either way every share a player holds pays its railroad's value plus income, divided
// by the railroad's shares held by players and rounded up, from the bank; treasuries are
// discarded.
export class HydratedFinalPayoff
    extends HydratableAction<typeof FinalPayoff>
    implements FinalPayoff
{
    declare type: ActionType.FinalPayoff
    declare metadata?: FinalPayoffMetadata

    constructor(data: FinalPayoff) {
        super(data, FinalPayoffValidator)
    }

    apply(state: HydratedPrairieGameState, _context?: MachineContext) {
        const end = this.validateEnd(state)
        if (end === GameEnd.EighthPayDividends) {
            state.dividendsPlayed += 1
        }
        const rates = state.openRailroads().map((railroadId) => ({
            railroadId,
            perShare: state.finalPayoffPerShare(railroadId)
        }))
        const payouts = payShareholders(state, rates)
        for (const railroad of state.railroads) {
            railroad.treasury = 0
        }
        this.metadata = { end, rates, payouts }
    }

    private validateEnd(state: HydratedPrairieGameState): GameEnd {
        const card = state.cardInPlay
        if (card === undefined) {
            assert(
                !state.canTakeTurn(state.turnPlayerId()),
                'The turn player can still take a turn'
            )
            return GameEnd.OutOfCards
        }
        assert(
            card.kind === CardKind.PayDividends && state.isFinalPayoffNext(),
            'Only the eighth Pay Dividends card pays the final payoff'
        )
        return GameEnd.EighthPayDividends
    }
}
