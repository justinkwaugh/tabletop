import {
    companyShareCount,
    dividendEntitlements,
    getCompany,
    hasTurnMark,
    markTurn,
    ownsNoTrain,
    type EarningsRules
} from '@tabletop/18xx'
import { assertExists } from '@tabletop/common'
import { SharesPerCompany1839 } from './companies.js'
import { BankPoolId1839, IpoPoolId1839 } from './names.js'
import { requireState1839, type HydratedState1839 } from './state.js'
import { Charters1839 } from './stock.js'
import { Market1839 } from './stockMarket.js'
import { phaseAtLeast } from './trains.js'

/** Marks a turn whose company had a train to run (§13.2). */
const HadTrainMark = 'had-train'

/** Notes, as a company runs, whether it had a train and which R trains have now run. */
export function observeRun(state: HydratedState1839): void {
    const result = state.routeStep?.result
    if (!result) return
    if (!ownsNoTrain(state, result.companyId)) markTurn(state, HadTrainMark)
    const ran = result.routes.filter((route) => route.revenue > 0).map((route) => route.trainId)
    state.ranTrainIds = [...new Set([...state.ranTrainIds, ...ran])]
}

/** Money goes to the treasury in tens (§8.3.4). */
const RetainedStep = 10

/** The price moves on ten times the dividend a share, wherever the shares are (§13.2, the designer). */
const PriceDividendMultiple = 10

/**
 * Half or nothing before blue, all or nothing from then on (§8.3.4). The price rises when ten
 * times the dividend a share reaches it, twice at double, and otherwise falls, twice without a
 * train (§13.2).
 */
export const EarningsRules1839: EarningsRules = {
    choices: (state) => [phaseAtLeast(state, 'blue') ? 'pay' : 'half-pay', 'withhold'],
    shareCount(state, companyId) {
        const count = companyShareCount(state, Charters1839, companyId)
        assertExists(count, 'Dividends require a share count')
        return count
    },
    entitlements: (state, companyId) =>
        dividendEntitlements(state, companyId, (certificate) => {
            if (certificate.poolId === IpoPoolId1839) return undefined
            return certificate.poolId === BankPoolId1839
                ? { kind: 'company', companyId }
                : certificate.owner
        }),
    retainedRevenue(_state, _companyId, choice, revenue) {
        if (choice === 'withhold') return revenue
        return choice === 'half-pay' ? Math.floor(revenue / (2 * RetainedStep)) * RetainedStep : 0
    },
    // A half-dividend is a twentieth of the revenue, rounded up, whatever the treasury kept.
    roundDividend: (_state, _companyId, amount, { choice, revenue }) =>
        choice === 'half-pay' ? Math.ceil(revenue / (2 * SharesPerCompany1839)) : Math.ceil(amount),
    marketEffect(state, companyId, { choice, baseDividendPerShare }) {
        if (!getCompany(state, companyId).floated) return { bonusPerShare: 0 }
        const { price } = Market1839.companySpace(state.stockMarket, companyId)
        const paid = choice === 'withhold' ? 0 : PriceDividendMultiple * baseDividendPerShare
        const rises = paid >= 2 * price ? 2 : paid >= price ? 1 : 0
        const falls = hasTurnMark(requireState1839(state), HadTrainMark) ? 1 : 2
        return {
            move: rises
                ? Market1839.companyMove(state.stockMarket, companyId, 'right', rises)
                : Market1839.companyMove(state.stockMarket, companyId, 'left', falls),
            bonusPerShare: 0
        }
    }
}
