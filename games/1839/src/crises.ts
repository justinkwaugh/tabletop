import {
    controllingOwner,
    finiteCashOwnedBy,
    recordStockRoundSale,
    type CashCrisisRules,
    type TrainFundingRules
} from '@tabletop/18xx'
import { assertExists } from '@tabletop/common'
import { EliminationRules1839 } from './bankruptcy.js'
import { Redemption1839 } from './redemption.js'
import { requireState1839 } from './state.js'
import { StockRules1839, shareSaleTerms1839 } from './stock.js'

/** The treasury shares that pay for a train once nothing else is left to (§8.4.1). */
const treasuryIssue: TrainFundingRules['issuanceTerms'] = (state, companyId, held) => {
    const funding = state.trainFunding
    const seller = { kind: 'company' as const, companyId }
    const terms = shareSaleTerms1839(state, companyId, held, seller)
    if (!funding || typeof terms === 'string') return undefined
    const short = funding.purchase.price - finiteCashOwnedBy(state, seller)
    const shares = Math.min(held, Math.ceil(short / terms.price))
    return { ...terms, maximumShares: shares, movement: shares }
}

/**
 * A director pays for a train their company cannot, selling shares as in a stock round but never
 * the operating company's directorship; each sale may be redeemed (§8.4.1).
 */
export const TrainFundingRules1839: TrainFundingRules = {
    includeMarketTrains: false,
    repeatSales: 'separate',
    contributors(state, companyId) {
        const director = controllingOwner(state, companyId)
        assertExists(director, 'Emergency funding requires a director')
        return [director]
    },
    issuesLast: true,
    issuanceTerms: treasuryIssue,
    saleTerms: shareSaleTerms1839,
    protectsPresidency: (companyId, operatingCompanyId) => companyId === operatingCompanyId,
    requiredSaleShares: () => 0,
    afterShareSale: (state, details) => Redemption1839.recordSale(state, details),
    elimination: EliminationRules1839
}

/**
 * What a player owes the bank, for their company or themselves (§8.4), never passing on the
 * directorship of the company the debt is for, nor of the local whose home fee is being raised,
 * though no company operates (§7.5; the designer).
 */
export const CashCrisisRules1839: CashCrisisRules = {
    market: StockRules1839.market,
    charters: StockRules1839.charters,
    presidencyCandidates: StockRules1839.presidencyCandidates,
    holdsMarketMove: StockRules1839.holdsMarketMove,
    saleTerms: shareSaleTerms1839,
    protectsPresidency: (companyId, debt, state) =>
        debt.companyId === companyId || requireState1839(state).companyFee?.companyId === companyId,
    afterSale(state, details) {
        Redemption1839.recordSale(state, details)
        if (state.stockRound.completed) return
        for (const { companyId } of details.sales)
            recordStockRoundSale(state.stockRound, details.seller, companyId)
    },
    elimination: EliminationRules1839
}
