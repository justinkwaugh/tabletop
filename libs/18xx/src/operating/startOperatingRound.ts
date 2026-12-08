import { currentPrivateRevenue, type CompanyCharters } from '../company/companyCharters.js'
import { OperatingRoundSnapshot, operatingRoundSnapshot } from './operatingRoundSnapshot.js'
import type { ValuationRules } from '../ending/finalWealth.js'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    ActionSource,
    GameAction,
    HydratableAction,
    assert,
    type HydratedGameState
} from '@tabletop/common'
import { CashPayment, settleCashPayments } from '../finance/cashPayments.js'
import { privateOwner, type FinancialState, type Owner } from '../finance/finance.js'
import type { TrainState } from '../trains/train.js'
import type { MapStateData } from '../map/mapState.js'
import { loanRate, type LoanRules, type LoanState } from '../loans/loans.js'
import {
    OperatingSet,
    hasLaterRound,
    nextOperatingCompany,
    type OperatingState,
    type OperatingRules
} from './operatingSet.js'

const Fields = Type.Object({
    type: Type.Literal('StartOperatingRound'),
    metadata: Type.Optional(
        Type.Object(
            {
                operatingSet: OperatingSet,
                payments: Type.Array(CashPayment),
                /** The title's payments after the privates', as 1848's Bank of England dividend. */
                roundPayments: Type.Optional(Type.Array(CashPayment)),
                snapshot: OperatingRoundSnapshot
            },
            { additionalProperties: false }
        )
    )
})
export const StartOperatingRound: Type.TObject<
    Omit<typeof GameAction.properties, 'type'> & typeof Fields.properties
> = Type.Object({ ...GameAction.properties, ...Fields.properties }, { additionalProperties: false })
export type StartOperatingRound = Type.Static<typeof StartOperatingRound>
const Validator = Compile(StartOperatingRound)
export function isStartOperatingRound(action: GameAction): action is StartOperatingRound {
    return (
        action instanceof HydratedStartOperatingRound ||
        (action.type === 'StartOperatingRound' && Validator.Check(action))
    )
}
export function canStartOperatingRound(state: OperatingState): boolean {
    const set = state.operatingSet
    return (
        !!set &&
        !set.completed &&
        (!set.privateIncomePaid || (!nextOperatingCompany(state) && hasLaterRound(set)))
    )
}
export class HydratedStartOperatingRound
    extends HydratableAction<typeof StartOperatingRound>
    implements StartOperatingRound
{
    declare type: 'StartOperatingRound'
    declare metadata?: StartOperatingRound['metadata']
    readonly #rules: OperatingRules
    readonly #valuationRules: ValuationRules
    readonly #loanRules: LoanRules | undefined
    constructor(
        data: StartOperatingRound,
        rules: OperatingRules,
        valuationRules: ValuationRules,
        loanRules?: LoanRules
    ) {
        super(data instanceof HydratedStartOperatingRound ? data.dehydrate() : data, Validator)
        this.#rules = rules
        this.#valuationRules = valuationRules
        this.#loanRules = loanRules
    }
    apply(
        state: HydratedGameState &
            OperatingState &
            LoanState &
            TrainState &
            Pick<MapStateData, 'tileInventory'>
    ): void {
        assert(
            this.source === ActionSource.System && canStartOperatingRound(state),
            'The next operating round is not ready'
        )
        const set = state.operatingSet!
        const payments = privateIncomePayments(state, this.#rules)
        settleCashPayments(state, payments)
        const roundPayments = this.#rules.roundStartPayments?.(state) ?? []
        settleCashPayments(state, roundPayments)
        if (set.privateIncomePaid) set.roundNumber++
        set.companyOrder = this.#rules.companyOrder(state)
        set.completedCompanyIds = []
        set.privateIncomePaid = true
        delete set.resumptions
        if (this.#loanRules) state.interestRate = loanRate(state, this.#loanRules)
        this.metadata = {
            operatingSet: structuredClone(set),
            payments,
            ...(roundPayments.length ? { roundPayments } : {}),
            snapshot: operatingRoundSnapshot(state, this.#valuationRules)
        }
    }
}

/** What a private pays its owner each operating round: the title's income, or its revenue. */
export function privateIncome<State extends FinancialState>(
    state: State,
    rules: {
        charters: CompanyCharters
        privateIncome?(state: State, privateId: string): number
    },
    privateId: string
): number {
    return rules.privateIncome
        ? rules.privateIncome(state, privateId)
        : currentPrivateRevenue(state, rules.charters, privateId)
}

export function privateIncomePayments<State extends FinancialState>(
    state: State,
    rules: {
        charters: CompanyCharters
        privateIncome?(state: State, privateId: string): number
        privateIncomeRecipient?(state: State, privateId: string, owner: Owner): Owner
    }
): CashPayment[] {
    return state.companies.flatMap((company) => {
        if (company.closed || company.kind !== 'private') return []
        const amount = privateIncome(state, rules, company.id)
        const owner = privateOwner(state, company.id)
        if (!amount || !owner || owner.kind === 'bank') return []
        const to = rules.privateIncomeRecipient?.(state, company.id, owner) ?? owner
        return [{ from: { kind: 'bank' } as const, to: { ...to }, amount }]
    })
}
