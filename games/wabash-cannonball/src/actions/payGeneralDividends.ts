import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, GameResult, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { DETROIT } from '../components/map.js'
import { RAILROAD_IDS, RailroadId } from '../components/railroads.js'
import { DECISIONS, industrialIncome } from '../components/rules.js'
import { ActionType } from '../definition/actions.js'
import { DevelopmentEffect, detroitStepGains } from '../model/development.js'
import { DividendPayout, payShareholders } from '../model/dividends.js'
import { generalDividendPerShare, generalDividendsDue } from '../model/economy.js'
import { EndCondition, endConditions } from '../model/endCheck.js'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { railroadIncome } from '../model/network.js'

export type DividendRate = Type.Static<typeof DividendRate>
export const DividendRate = Type.Object({
    railroadId: Type.Enum(RailroadId),
    income: Type.Integer({ minimum: 0 }),
    perShare: Type.Integer({ minimum: 0 })
})

export type DetroitStep = Type.Static<typeof DetroitStep>
export const DetroitStep = Type.Object({
    from: Type.Integer(),
    to: Type.Integer(),
    gains: Type.Array(DevelopmentEffect)
})

export type PayGeneralDividendsMetadata = Type.Static<typeof PayGeneralDividendsMetadata>
export const PayGeneralDividendsMetadata = Type.Object({
    rates: Type.Array(DividendRate),
    payouts: Type.Array(DividendPayout),
    // Which General Dividends these are, counted from 1: the dividend cycle they end.
    cycle: Type.Integer({ minimum: 1 }),
    endConditions: Type.Array(Type.Enum(EndCondition)),
    detroitStep: Type.Optional(DetroitStep)
})

export type PayGeneralDividends = Type.Static<typeof PayGeneralDividends>
export const PayGeneralDividends = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.PayGeneralDividends),
            metadata: Type.Optional(PayGeneralDividendsMetadata)
        })
    ])
)

export const PayGeneralDividendsValidator = Compile(PayGeneralDividends)

export function isPayGeneralDividends(action?: GameAction): action is PayGeneralDividends {
    return action?.type === ActionType.PayGeneralDividends
}

export class HydratedPayGeneralDividends
    extends HydratableAction<typeof PayGeneralDividends>
    implements PayGeneralDividends
{
    declare type: ActionType.PayGeneralDividends
    declare metadata?: PayGeneralDividendsMetadata

    constructor(data: PayGeneralDividends) {
        super(data, PayGeneralDividendsValidator)
    }

    // General Dividends: every railroad pays each share its income divided by its shares
    // sold, rounded up, and one with no share sold pays nothing. The end of the game is then
    // checked; only if it goes on do the markers go back to Start and Detroit step (rulings:
    // the end check comes before Detroit's step).
    apply(state: HydratedWabashGameState, _context?: MachineContext) {
        assert(generalDividendsDue(state.decisions), 'Two Decision markers must be in End')
        const rates = RAILROAD_IDS.map((railroadId) => ({
            railroadId,
            income: railroadIncome(state, railroadId),
            perShare: generalDividendPerShare(state, railroadId)
        }))
        const payouts = rates.flatMap((rate) =>
            payShareholders(state, rate.railroadId, rate.perShare)
        )
        const cycle = state.cycles.endRound(state.actionCount).number
        const ended = endConditions(state)
        const metadata: PayGeneralDividendsMetadata = {
            rates,
            payouts,
            cycle,
            endConditions: ended
        }
        if (ended.length === 0) {
            metadata.detroitStep = this.continueGame(state)
            state.cycles.startRound(state.actionCount + 1)
        } else {
            this.endGame(state)
        }
        this.metadata = metadata
    }

    // End of the game: the most cash wins; players tied on it share the win (rulings: ties
    // share the win).
    private endGame(state: HydratedWabashGameState) {
        const winners = state.richestPlayerIds()
        state.winningPlayerIds = winners
        state.result = winners.length > 1 ? GameResult.Draw : GameResult.Win
    }

    // General Dividends: the markers go back to Start and Detroit moves one box, each
    // railroad there gaining the step.
    private continueGame(state: HydratedWabashGameState): DetroitStep {
        for (const decision of DECISIONS) {
            state.decisions[decision] = 0
        }
        const gains = detroitStepGains(state)
        const from = industrialIncome(DETROIT, state.industry[DETROIT])
        state.industry[DETROIT] += 1
        return { from, to: industrialIncome(DETROIT, state.industry[DETROIT]), gains }
    }
}
