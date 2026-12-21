import { ActionSource, assert, type HydratedAction, type MachineContext } from '@tabletop/common'
import * as Type from 'typebox'
import type { ActionDefinition } from '../actions/actionDefinition.js'
import { systemAction } from '../actions/titleAction.js'
import { Nationalisation } from '../company/nationalisation.js'
import { CashPayment, settleCashPayments } from '../finance/cashPayments.js'
import { controllingOwner, finiteCashOwnedBy } from '../finance/finance.js'
import type { HydratedEighteenXXState } from '../game/eighteenXXState.js'
import type { EighteenXXStateHandler } from '../game/eighteenXXTitleRules.js'
import { SystemActionFirstHandler } from '../game/systemActionFirstHandler.js'
import { hasTurnMark, markTurn } from '../operating/finishOperatingTurn.js'
import { nextOperatingCompany } from '../operating/operatingSet.js'
import { pendingCompanyDecision } from '../privates/companyDecision.js'
import type { TrainRules } from '../trains/trainPurchase.js'
import { purchaseChoices } from '../transfers/purchaseChoices.js'
import type { TransferRules } from '../transfers/purchaseOffer.js'
import { automaticBorrowing } from './automaticBorrowing.js'
import { LoanRecord, companyLoans, repayLoan, turnInterestOwed, type LoanRules } from './loans.js'

type State = HydratedEighteenXXState

/** The turn mark of a company whose interest and repayments are settled. */
const LoansSettled = 'loans-settled'

const SettleLoansAction = systemAction('SettleLoans', {
    companyId: Type.String({ minLength: 1 }),
    metadata: Type.Optional(
        Type.Object(
            {
                interest: Type.Integer({ minimum: 0 }),
                /** Loans taken to pay the interest. */
                loans: Type.Array(LoanRecord),
                payments: Type.Array(CashPayment),
                repayments: Type.Array(CashPayment),
                /** The company could not pay its interest and was nationalised. */
                nationalisation: Type.Optional(Nationalisation)
            },
            { additionalProperties: false }
        )
    )
})
export const SettleLoans = SettleLoansAction.schema
export type SettleLoans = Type.Static<typeof SettleLoans>
export const isSettleLoans = SettleLoansAction.is

export type LoanSettlement = NonNullable<SettleLoans['metadata']>

/** The rules that say whether a director can still buy a private before repaying loans. */
export type PrivatePurchaseRules = { transfers: TransferRules; trains: TrainRules }

/**
 * The loan step of a title whose companies borrow only as payments need: interest is due on the
 * loans the company began its turn with, borrowing where its treasury falls short; a company that
 * still cannot pay pays nothing and is nationalised, its loans repaid from its cash. Then it
 * repays every loan it can (1861 §10.8–§10.9, 1867 GTG §8.10). Where companies may buy privates
 * during their turn, a director whose company has loans may buy them first and then settles by
 * choice (1861 §10).
 */
export class LoanSettlements {
    constructor(
        readonly loans: LoanRules,
        readonly nationalise: (state: State, companyId: string) => Nationalisation,
        readonly privatePurchases?: PrivatePurchaseRules
    ) {}

    settle(state: State, companyId: string): LoanSettlement {
        const treasury = { kind: 'company' as const, companyId }
        const interest = turnInterestOwed(state, this.loans, companyId)
        const loans =
            interest > finiteCashOwnedBy(state, treasury)
                ? automaticBorrowing(this.loans).borrowFor(state, companyId, interest)
                : []
        delete state.turnLoans
        markTurn(state, LoansSettled)
        if (interest > finiteCashOwnedBy(state, treasury))
            return {
                interest,
                loans,
                payments: [],
                repayments: [],
                nationalisation: this.nationalise(state, companyId)
            }
        const payments: CashPayment[] = interest
            ? [{ from: treasury, to: { kind: 'bank' }, amount: interest }]
            : []
        settleCashPayments(state, payments)
        const repayments: CashPayment[] = []
        while (
            companyLoans(state, companyId) &&
            finiteCashOwnedBy(state, treasury) >= this.loans.value
        )
            repayments.push(repayLoan(state, this.loans, companyId).payment)
        return { interest, loans, payments, repayments }
    }

    /** The company whose loans are due: the one operating, as it comes to buy trains. */
    due(state: State): string | undefined {
        const companyId = this.unsettled(state)
        return companyId && !this.held(state, companyId) ? companyId : undefined
    }

    /** The company whose director may still buy privates before it settles its loans. */
    holding(state: State): string | undefined {
        const companyId = this.unsettled(state)
        return companyId && this.held(state, companyId) ? companyId : undefined
    }

    private unsettled(state: State): string | undefined {
        const companyId = nextOperatingCompany(state)
        if (!companyId || state.machineState !== 'BuyingTrains') return undefined
        return hasTurnMark(state, LoansSettled) ? undefined : companyId
    }

    private held(state: State, companyId: string): boolean {
        if (!this.privatePurchases || !companyLoans(state, companyId)) return false
        if (pendingCompanyDecision(state)) return true
        const director = controllingOwner(state, companyId)?.playerId
        if (!director) return false
        const { transfers, trains } = this.privatePurchases
        return purchaseChoices(state, director, transfers, trains).some(
            (choice) => choice.request.asset.kind === 'private'
        )
    }

    private settlesByChoice(state: State, action: SettleLoans): boolean {
        return (
            this.holding(state) === action.companyId &&
            action.playerId !== undefined &&
            controllingOwner(state, action.companyId)?.playerId === action.playerId
        )
    }

    actions(): ActionDefinition[] {
        return LoanSettlements.actionsOf(this)
    }

    private static actionsOf(settlements: LoanSettlements): ActionDefinition[] {
        class HydratedSettleLoans extends SettleLoansAction.Base implements SettleLoans {
            declare type: 'SettleLoans'
            declare companyId: string
            declare metadata?: SettleLoans['metadata']
            declare playerId?: string
            apply(state: State): void {
                assert(
                    (this.source === ActionSource.System &&
                        settlements.due(state) === this.companyId) ||
                        settlements.settlesByChoice(state, this),
                    'Loans are settled once a turn, by the system or by a director done buying privates'
                )
                this.metadata = settlements.settle(state, this.companyId)
            }
        }
        return [SettleLoansAction.define((action) => new HydratedSettleLoans(action))]
    }

    /**
     * Loans are settled as the company comes to buy trains, after its earnings, or when its
     * director is done buying privates; a company nationalised for its interest ends its turn
     * there.
     */
    settles<S extends State>(handler: EighteenXXStateHandler<S>): EighteenXXStateHandler<S> {
        return new SystemActionFirstHandler(
            new PrivatesBeforeLoansHandler(handler, this),
            SettleLoans,
            (state) => {
                const companyId = this.due(state)
                return companyId ? { companyId } : undefined
            },
            (state, action) => {
                assert(isSettleLoans(action), 'The loan step settles loans')
                return action.metadata?.nationalisation ? 'OperatingSet' : state.machineState
            }
        )
    }
}

/** While a director may buy privates first, the turn waits for them to settle the loans. */
class PrivatesBeforeLoansHandler<S extends State> implements EighteenXXStateHandler<S> {
    constructor(
        private readonly handler: EighteenXXStateHandler<S>,
        private readonly settlements: LoanSettlements
    ) {}
    isValidAction(action: HydratedAction, context: MachineContext<S>): boolean {
        const companyId = this.settlements.holding(context.gameState)
        if (!companyId) return this.handler.isValidAction(action, context)
        return (
            isSettleLoans(action) &&
            action.companyId === companyId &&
            controllingOwner(context.gameState, companyId)?.playerId === action.playerId
        )
    }
    validActionsForPlayer(playerId: string, context: MachineContext<S>): string[] {
        const companyId = this.settlements.holding(context.gameState)
        if (!companyId) return this.handler.validActionsForPlayer(playerId, context)
        return controllingOwner(context.gameState, companyId)?.playerId === playerId
            ? ['SettleLoans']
            : []
    }
    enter(context: MachineContext<S>): void {
        this.handler.enter(context)
    }
    onAction(action: HydratedAction, context: MachineContext<S>): string {
        if (!isSettleLoans(action)) return this.handler.onAction(action, context)
        return action.metadata?.nationalisation ? 'OperatingSet' : context.gameState.machineState
    }
}
