import { describe, expect, it } from 'vitest'
import type { LoanRules } from '@tabletop/18xx'
import { minimalPlayState, minimalStockRules } from '@tabletop/18xx/testing'
import { LoanModule, type LoanSession } from './loanModule.svelte.js'
import { testSession } from './moduleTestSession.js'

const rules: LoanRules = {
    market: minimalStockRules.market,
    value: 100,
    supply: 15,
    capacity: () => 5,
    rate: { loansPerRow: 5, rates: [5, 10, 15] },
    interestDefault: () => ({ payments: [], marketMoves: [], unpaid: 0 })
}

function loanModule(
    { interestRate, loans }: { interestRate?: number; loans?: number } = {},
    loanRules: LoanRules = rules
) {
    const play = minimalPlayState()
    const [company, ...others] = play.companies
    const state: LoanSession['state'] = {
        ...play,
        interestRate,
        companies: [{ ...company, loans }, ...others]
    }
    return new LoanModule(testSession(state, { loanRules }, []).session, () => true)
}

describe('LoanModule', () => {
    it('gives the interest one loan pays this round and the next', () => {
        const loans = loanModule({ interestRate: 5, loans: 6 })
        expect(loans.interestPerLoan).toBe(5)
        expect(loans.nextInterestPerLoan).toBe(10)
    })

    it('gives the next round’s interest between operating rounds', () => {
        expect(loanModule({ loans: 6 }).interestPerLoan).toBe(10)
    })

    it('takes the rate as a share of the loan’s value', () => {
        const loans = loanModule({ interestRate: 10 }, { ...rules, value: 200 })
        expect(loans.interestPerLoan).toBe(20)
        expect(loans.rateTable?.rows.map((row) => row.interest)).toEqual([10, 20, 30])
    })
})
