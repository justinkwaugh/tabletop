import type { LoanRules } from '@tabletop/18xx'
import { BankOfEnglandId1848 } from './companies.js'
import { requireState1848 } from './state.js'
import { Market1848 } from './stockMarket.js'
import { Phases1848 } from './trains.js'

/** The Bank of England's twenty loan markers (§5.4.1). */
export const LoanSupply1848 = 20
/** Loans a company may take of its own choosing (§5.6.3). */
const VoluntaryLoans = 5
/** Loans from the first 3/3+ (§5.6.1, §9.3). */
const LoanPhaseId = '3'

/**
 * Loans from the Bank of England, £100 each, never repaid and free of interest: one a turn of the
 * company's own choosing, five at most; the first of a turn moves its price two spaces left and
 * each further one three, as the Bank of England's rises a space (§5.6).
 */
export const LoanRules1848: LoanRules = {
    market: Market1848,
    inPlay: (state) => Phases1848.isAtLeast(requireState1848(state).phaseId, LoanPhaseId),
    value: 100,
    supply: LoanSupply1848,
    capacity: () => VoluntaryLoans,
    rate: () => 0,
    takeMove: (earlier) => ({ direction: 'left', steps: earlier ? 3 : 2 }),
    lender: { kind: 'company', companyId: BankOfEnglandId1848 },
    lenderMove: { direction: 'right', steps: 1 },
    neverRepaid: true,
    loansPerTurn: 1,
    interestDefault: () => ({ payments: [], marketMoves: [], unpaid: 0 })
}

/**
 * Loans for a train the company must buy from the bank: as many as it needs, beyond five and
 * the one a turn, while the Bank of England has any (§5.6.3, §8.4).
 */
export const CompulsoryLoanRules1848: LoanRules = {
    ...LoanRules1848,
    inPlay: () => true,
    capacity: () => LoanSupply1848,
    loansPerTurn: undefined
}
