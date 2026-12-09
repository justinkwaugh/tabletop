import { allSharesHeld, certificatesInPool, type StockRoundRules } from '@tabletop/18xx'
import { BankPoolId1839, IpoPoolId1839 } from './names.js'

/**
 * Passing takes the next number card, acting gives it back; the cards are the next round's order
 * (§7.1). As the round ends a company with pool shares falls, and one with none in the pool or
 * the IPO rises.
 */
export const StockRoundRules1839: StockRoundRules = {
    passing: 'pass-order',
    nextPlayerOrder: (state) => [...state.stockRound.passedPlayerIds],
    soldOut: (state, companyId) =>
        allSharesHeld(state, companyId, (certificate) => certificate.poolId !== IpoPoolId1839) &&
        !inBankPool(state, companyId),
    poolDrop: (state, companyId) => (inBankPool(state, companyId) ? 1 : 0)
}

function inBankPool(state: Parameters<StockRoundRules['soldOut']>[0], companyId: string): boolean {
    return certificatesInPool(state, BankPoolId1839).some(
        (certificate) => certificate.companyId === companyId
    )
}
