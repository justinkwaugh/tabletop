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
    loanRules: LoanRules = rules,
    fixedTerms = false
) {
    const play = minimalPlayState()
    const [company, ...others] = play.companies
    const state: LoanSession['state'] = {
        ...play,
        interestRate,
        companies: [{ ...company, loans }, ...others]
    }
    return new LoanModule(
        testSession(state, { loanRules }, []).session,
        () => true,
        () => fixedTerms
    )
}

describe('LoanModule', () => {
    it('gives the interest one loan pays this round and the next', () => {
        const loans = loanModule({ interestRate: 5, loans: 6 })
        expect(loans.interestPerLoan).toEqual({ current: 5, next: 10 })
    })

    it('gives the next round’s interest between operating rounds', () => {
        expect(loanModule({ loans: 6 }).interestPerLoan).toEqual({ current: 10, next: 10 })
    })

    it('takes the rate as a share of the loan’s value', () => {
        const loans = loanModule({ interestRate: 10 }, { ...rules, value: 200 })
        expect(loans.interestPerLoan).toEqual({ current: 20, next: 10 })
        expect(loans.rateTable?.rows.map((row) => row.interestPerLoan)).toEqual([10, 20, 30])
    })

    it('names no interest for a title whose loan terms are fixed', () => {
        expect(loanModule({ interestRate: 5 }, rules, true).interestPerLoan).toBeUndefined()
    })
})
