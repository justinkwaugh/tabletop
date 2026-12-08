import { assert } from '@tabletop/common'
import { finiteCashOwnedBy, type FinancialState } from '../finance/finance.js'
import {
    loanInterest,
    loanTakeMove,
    takeLoan,
    takeLoanReason,
    companyLoans,
    loansRemaining,
    type LoanRecord,
    type LoanRules,
    type LoanState
} from './loans.js'

/**
 * Where borrowing for a payment would leave the company: the loans it would take, the price they
 * leave, and whether they raise the payment before the loans run out or its price reaches zero.
 */
export type BorrowingForecast = {
    loans: number
    /** The share price the loans leave; none for a company without one, as 1861's RSR. */
    priceAfter?: number
    funded: boolean
}

/**
 * Loans the system takes for a company that cannot otherwise make a payment, the fewest the
 * payment needs, as 1861's companies borrow only for track, interest and a trainless company's
 * train (§10.2). The title says which payments may borrow by giving this to the rules that
 * make them.
 */
export interface AutomaticBorrowing {
    /** What borrowing every loan the company may still take would add to its cash. */
    capacity(state: FinancialState, companyId: string): number
    /**
     * Takes the fewest loans that let the company pay the amount; if they are not enough, all it
     * may, stopping once a loan takes its price to zero, where the company closes.
     */
    borrowFor(state: FinancialState, companyId: string, amount: number): LoanRecord[]
    /** What `borrowFor` would take for the amount, without taking it. */
    forecast(state: FinancialState, companyId: string, amount: number): BorrowingForecast
}

/** Construction and train purchases see only part of the state that loans are recorded in. */
function requireLoanState(state: FinancialState): LoanState {
    assert(isLoanState(state), 'Borrowing requires the loan state')
    return state
}

function isLoanState(state: FinancialState): state is LoanState {
    return 'stockMarket' in state && 'stockRound' in state
}

/** What one loan adds to the company's cash, less any interest paid as it is taken. */
export function loanProceeds(state: LoanState, rules: LoanRules): number {
    return rules.value - (rules.interestWhenTaken ? loanInterest(state, rules) : 0)
}

/** The loans the company may still take now: none if it may not borrow, else what its limits leave. */
function loansAvailable(state: LoanState, rules: LoanRules, companyId: string): number {
    if (takeLoanReason(state, rules, companyId)) return 0
    const earlier = state.turnLoans?.companyId === companyId ? state.turnLoans.loans : 0
    return Math.max(
        0,
        Math.min(
            rules.capacity(state, companyId) - companyLoans(state, companyId),
            loansRemaining(state, rules),
            rules.loansPerTurn === undefined ? Infinity : rules.loansPerTurn - earlier
        )
    )
}

export function automaticBorrowing(rules: LoanRules): AutomaticBorrowing {
    const proceeds = (state: LoanState) => loanProceeds(state, rules)
    const borrowing: AutomaticBorrowing = {
        capacity(financial, companyId) {
            const state = requireLoanState(financial)
            return loansAvailable(state, rules, companyId) * proceeds(state)
        },
        borrowFor(financial, companyId, amount) {
            const state = requireLoanState(financial)
            const { loans } = borrowing.forecast(state, companyId, amount)
            return Array.from({ length: loans }, () => takeLoan(state, rules, companyId))
        },
        forecast(financial, companyId, amount) {
            const state = requireLoanState(financial)
            assert(proceeds(state) > 0, 'A loan must add to the company’s cash')
            const chart = rules.marketFor?.(state) ?? rules.market
            const stockMarket = structuredClone(state.stockMarket)
            const priced = stockMarket.stacks.some((stack) => stack.companyIds.includes(companyId))
            const priceAfter = () =>
                priced ? chart.companySpace(stockMarket, companyId).price : undefined
            // A loan that takes the price to zero closes the company; it borrows no further.
            const open = () => priceAfter() !== 0
            const earlier = state.turnLoans?.companyId === companyId ? state.turnLoans.loans : 0
            const available = loansAvailable(state, rules, companyId)
            let cash = finiteCashOwnedBy(state, { kind: 'company', companyId })
            let loans = 0
            while (cash < amount && open() && loans < available) {
                const move = loanTakeMove(rules, earlier + loans)
                if (move)
                    chart.moveCompanyMarker(stockMarket, companyId, move.direction, move.steps)
                cash += proceeds(state)
                loans++
            }
            const price = priceAfter()
            return {
                loans,
                ...(price === undefined ? {} : { priceAfter: price }),
                funded: cash >= amount && open()
            }
        }
    }
    return borrowing
}
