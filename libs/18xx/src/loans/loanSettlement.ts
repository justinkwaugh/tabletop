import {
    ActionSource,
    assert,
    assertExists,
    type HydratedAction,
    type MachineContext
} from '@tabletop/common'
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

export type PrivatePurchaseRules = { transfers: TransferRules; trains: TrainRules }

/**
 * The loan step of a title whose companies borrow only as payments need: interest is due on the
 * loans the company began its turn with, borrowing where its treasury falls short; a company that
 * still cannot pay pays nothing and is nationalised, its loans repaid from its cash. Then it
 * repays every loan it can (1861 §10.8–§10.9, 1867 GTG §8.10). A company may buy privates at any
 * point in its turn, so a director whose company has loans may buy them before it settles
 * (1861 §10, 1867 RoP §10).
 */
export class LoanSettlements {
    constructor(
        readonly loans: LoanRules,
        readonly nationalise: (state: State, companyId: string) => Nationalisation,
        readonly privatePurchases: PrivatePurchaseRules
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

    director(state: State, companyId: string): string {
        const owner = controllingOwner(state, companyId)
        assertExists(owner, 'An operating company has a director')
        return owner.playerId
    }

    accepts(state: State, action: Pick<SettleLoans, 'source' | 'companyId' | 'playerId'>): boolean {
        if (action.source === ActionSource.System && this.due(state) === action.companyId)
            return true
        if (this.holding(state) !== action.companyId) return false
        // Games recorded before the hold settled here with a System Action naming no player.
        if (action.source === ActionSource.System && action.playerId === undefined) return true
        return action.playerId === this.director(state, action.companyId)
    }

    static nextState(state: State, action: HydratedAction): string {
        assert(isSettleLoans(action), 'The loan step settles loans')
        return action.metadata?.nationalisation ? 'OperatingSet' : state.machineState
    }

    private unsettled(state: State): string | undefined {
        const companyId = nextOperatingCompany(state)
        if (!companyId || state.machineState !== 'BuyingTrains') return undefined
        return hasTurnMark(state, LoansSettled) ? undefined : companyId
    }

    private held(state: State, companyId: string): boolean {
        if (!companyLoans(state, companyId)) return false
        // An offer for a private awaits its seller, and the purchase may follow.
        if (pendingCompanyDecision(state)) return true
        // A national company has no director and buys no privates (1861 §7.4, 1867 GTG §3.1).
        const director = controllingOwner(state, companyId)?.playerId
        if (!director) return false
        const { transfers, trains } = this.privatePurchases
        return purchaseChoices(state, director, transfers, trains).some(
            (choice) => choice.request.asset.kind === 'private'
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
                    settlements.accepts(state, this),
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
            LoanSettlements.nextState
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
        if (!this.settlements.holding(context.gameState))
            return this.handler.isValidAction(action, context)
        return isSettleLoans(action) && this.settlements.accepts(context.gameState, action)
    }
    validActionsForPlayer(playerId: string, context: MachineContext<S>): string[] {
        const state = context.gameState
        const companyId = this.settlements.holding(state)
        if (!companyId) return this.handler.validActionsForPlayer(playerId, context)
        return this.settlements.director(state, companyId) === playerId ? ['SettleLoans'] : []
    }
    enter(context: MachineContext<S>): void {
        this.handler.enter(context)
    }
    onAction(action: HydratedAction, context: MachineContext<S>): string {
        return isSettleLoans(action)
            ? LoanSettlements.nextState(context.gameState, action)
            : this.handler.onAction(action, context)
    }
}
