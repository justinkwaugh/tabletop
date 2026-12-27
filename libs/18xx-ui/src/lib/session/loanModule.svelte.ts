import { assert, assertExists } from '@tabletop/common'
import {
    RepayLoan,
    SettleLoans,
    TakeLoan,
    companyLoans,
    finiteCashOwnedBy,
    interestAtRate,
    isPayInterest,
    loanInterest,
    loanRate,
    loanRateTable,
    loansOutstanding,
    loansRemaining,
    nextOperatingCompany,
    turnInterestOwed,
    type EighteenXXState,
    type EighteenXXTitleRules,
    type LoanState
} from '@tabletop/18xx'
import type { ModuleSession } from './moduleSession.js'
import { loanRateTableView } from '../loans/loanRateTable.js'

export type LoanSession = ModuleSession<
    LoanState & Pick<EighteenXXState, 'machineState' | 'operatingSet'>,
    Pick<EighteenXXTitleRules, 'loanRules'>
>

export class LoanModule {
    constructor(
        private readonly session: LoanSession,
        private readonly operatingRoundInProgress: () => boolean,
        private readonly fixedTerms: () => boolean
    ) {}

    /** The title's loans, where they are in this game. */
    rules = $derived.by(() => {
        const rules = this.session.rules.loanRules
        return rules && (rules.inPlay?.(this.session.state) ?? true) ? rules : undefined
    })
    /**
     * What one loan pays this operating round, or would pay in the next between rounds, and what it
     * would pay in the next from the loans now outstanding, where the amount changes with play.
     */
    interestPerLoan = $derived.by(() => {
        const rules = this.rules
        if (!rules || this.fixedTerms()) return undefined
        const state = this.session.state
        return {
            current: loanInterest(state, rules),
            next: interestAtRate(rules.value, loanRate(state, rules))
        }
    })
    /** The loans the bank has left to lend, where they are the bank's and they run out. */
    remaining = $derived.by(() => {
        const rules = this.rules
        return rules && !rules.lender && Number.isFinite(rules.supply)
            ? loansRemaining(this.session.state, rules)
            : undefined
    })
    /** The title's printed rate table, where its rate rises with the loans outstanding. */
    rateTable = $derived.by(() => {
        const state = this.session.state
        const rules = this.rules
        const table = rules && loanRateTable(state, rules)
        if (!table) return undefined
        const roundRate = this.operatingRoundInProgress() ? state.interestRate : undefined
        return loanRateTableView(table, rules.value, loansOutstanding(state), roundRate)
    })
    operatingCompanyId = $derived.by(() =>
        this.rules && this.session.state.machineState !== 'StockRound'
            ? nextOperatingCompany(this.session.state)
            : undefined
    )
    canTake = $derived.by(
        () => this.session.interactive && this.session.validActionTypes.includes('TakeLoan')
    )
    /** The interest the operating company has paid this turn, once it has. */
    interestPaid = $derived.by(() => {
        const companyId = this.operatingCompanyId
        const actions = this.session.recordedActions
        const turnStart = actions.findLastIndex((action) => action.type === 'StartOperatingTurn')
        const payment = actions
            .slice(turnStart + 1)
            .find((action) => isPayInterest(action) && action.companyId === companyId)
        return payment && isPayInterest(payment) ? payment.metadata : undefined
    })
    /** The interest the operating company will owe this turn on its loans now, until it pays. */
    interestDue = $derived.by(() => {
        const rules = this.rules
        const companyId = this.operatingCompanyId
        if (!rules || rules.automatic || !companyId || this.interestPaid) return undefined
        return turnInterestOwed(this.session.state, rules, companyId) || undefined
    })
    canRepay = $derived.by(
        () => this.session.interactive && this.session.validActionTypes.includes('RepayLoan')
    )
    canSettle = $derived.by(
        () => this.session.interactive && this.session.validActionTypes.includes('SettleLoans')
    )
    /** What settling the operating company's loans now would pay and repay. */
    settlement = $derived.by(() => {
        const rules = this.rules
        const companyId = this.operatingCompanyId
        if (!rules || !companyId) return undefined
        const state = this.session.state
        const interest = turnInterestOwed(state, rules, companyId)
        const left = finiteCashOwnedBy(state, { kind: 'company', companyId }) - interest
        const repaid = Math.min(
            companyLoans(state, companyId),
            Math.max(0, Math.floor(left / rules.value))
        )
        return { interest, repaid }
    })

    /** Whether a company holds loans: any but a lending company, as 1848's Bank of England. */
    borrows(companyId: string): boolean {
        const lender = this.rules?.lender
        return !!this.rules && !(lender?.kind === 'company' && lender.companyId === companyId)
    }
    loans(companyId: string): number {
        return companyLoans(this.session.state, companyId)
    }
    capacity(companyId: string): number {
        assertExists(this.rules, 'This title has no loans')
        return this.rules.capacity(this.session.state, companyId)
    }
    /** The company's loans against its limit, or alone where it may borrow without one. */
    held(companyId: string): string {
        const capacity = this.capacity(companyId)
        const loans = this.loans(companyId)
        return Number.isFinite(capacity) ? `${loans}/${capacity}` : String(loans)
    }

    async take(companyId: string) {
        assert(this.canTake, 'The company cannot borrow now')
        await this.session.applyAction(this.session.createPlayerAction(TakeLoan, { companyId }))
    }
    async settle(companyId: string) {
        assert(this.canSettle, 'The company cannot settle its loans now')
        await this.session.applyAction(this.session.createPlayerAction(SettleLoans, { companyId }))
    }
    async repay(companyId: string) {
        assert(this.canRepay, 'The company cannot repay a loan now')
        await this.session.applyAction(this.session.createPlayerAction(RepayLoan, { companyId }))
    }
}
