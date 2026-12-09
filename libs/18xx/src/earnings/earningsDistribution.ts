import * as Type from 'typebox'
import { actsFor, inReceivership, type ReceivershipRules } from '../finance/receivership.js'
import { assert } from '@tabletop/common'
import {
    Owner,
    getCompany,
    sameOwner,
    signedShares,
    type Certificate,
    type FinancialState
} from '../finance/finance.js'
import { CashPayment } from '../finance/cashPayments.js'
import { StockMarketMove, type StockMarket } from '../stock/stockMarket.js'
import type { TrainRunningState } from '../routes/route.js'
export const EarningsChoice = Type.Union([
    Type.Literal('pay'),
    Type.Literal('withhold'),
    Type.Literal('half-pay'),
    /** Pay out the revenue with a top-up from the treasury, as 1862's George Hudson allows. */
    Type.Literal('top-up')
])
export type EarningsChoice = Type.Static<typeof EarningsChoice>
export const SeparateEarnings = Type.Object(
    { choice: EarningsChoice, revenue: Type.Integer({ minimum: 1 }) },
    { additionalProperties: false }
)
export type SeparateEarnings = Type.Static<typeof SeparateEarnings>
export const EarningsDetails = Type.Object(
    {
        companyId: Type.String(),
        choice: EarningsChoice,
        revenue: Type.Integer({ minimum: 0 }),
        retained: Type.Integer({ minimum: 0 }),
        dividendPerShare: Type.Integer({ minimum: 0 }),
        bonusPerShare: Type.Integer({ minimum: 0 }),
        bankAdjustment: Type.Integer(),
        payments: Type.Array(CashPayment),
        charges: Type.Optional(Type.Array(CashPayment)),
        marketMove: Type.Optional(StockMarketMove),
        /** What the treasury added to the revenue paid out. */
        topUp: Type.Optional(Type.Integer({ minimum: 1 })),
        /** The part of the revenue decided apart from the rest, and what was chosen for it. */
        separate: Type.Optional(SeparateEarnings),
        /** What the run's revenue gave up before it was distributed, such as 1856's unpaid interest. */
        deducted: Type.Optional(Type.Integer({ minimum: 1 })),
        /** What the company added to the run's revenue before it was distributed. */
        added: Type.Optional(Type.Integer({ minimum: 1 }))
    },
    { additionalProperties: false }
)
export type EarningsDetails = Type.Static<typeof EarningsDetails>
export const EarningsFields = { earningsDistribution: Type.Optional(EarningsDetails) }
export type EarningsState = Type.Static<Type.TObject<typeof EarningsFields>>
export type DistributionState = TrainRunningState & EarningsState & { stockMarket: StockMarket }
export type DividendEntitlement = { owner: Owner; shares: number }
export type DistributionSummary = Pick<EarningsDetails, 'choice' | 'revenue' | 'retained'> & {
    baseDividendPerShare: number
}
export interface EarningsRules {
    choices(state: DistributionState, companyId: string): EarningsChoice[]
    /**
     * The choice a company takes with no decision from its owner, one of its ``choices``, such
     * as 1880's foreign investors' withholding (§VII); undefined where its owner decides.
     */
    automaticChoice?(state: DistributionState, companyId: string): EarningsChoice | undefined
    shareCount(state: DistributionState, companyId: string): number
    entitlements(state: DistributionState, companyId: string): DividendEntitlement[]
    /** What the company keeps of the revenue; ``separate`` is the part of it decided apart. */
    retainedRevenue(
        state: DistributionState,
        companyId: string,
        choice: EarningsChoice,
        revenue: number,
        separate?: SeparateEarnings
    ): number
    /**
     * The part of the run's revenue the company may decide apart from the rest, as that of
     * 1822's permanent 2-train (§5.14.2); undefined or zero where the run has none.
     */
    separateRevenue?(state: DistributionState, companyId: string): number | undefined
    /**
     * The dividend per share from ``amount``, the revenue not retained over the share count;
     * ``distribution`` lets a title work it from the whole revenue instead, as 1839's half-dividend
     * of a twentieth of it (§8.3.4).
     */
    roundDividend(
        state: DistributionState,
        companyId: string,
        amount: number,
        distribution: { choice: EarningsChoice; revenue: number }
    ): number
    /**
     * A holder's payment where the title rounds each holding rather than each share; undefined
     * leaves the holder their shares times the dividend per share.
     */
    holderDividend?(
        state: DistributionState,
        companyId: string,
        holding: { shares: number; choice: EarningsChoice; revenue: number }
    ): number | undefined
    marketEffect(
        state: DistributionState,
        companyId: string,
        distribution: DistributionSummary
    ): { move?: StockMarketMove; bonusPerShare: number }
    afterDistribution?(state: DistributionState, companyId: string): void
    /**
     * What the run's revenue gives up before it is distributed, as 1856 takes interest its
     * treasury could not pay (Pay Interest); none unless given.
     */
    revenueDeduction?(state: DistributionState, companyId: string): number
    /**
     * What the company adds to the run's revenue before it is distributed, as 18RoyalGorge's
     * shipped gold adds $50 (Shipping Gold); none unless given.
     */
    revenueAddition?(state: DistributionState, companyId: string): number
    /**
     * What the company's treasury may add to its revenue to pay it all out, offered as the
     * ``top-up`` choice; undefined or zero offers none (1862 §7.8.6).
     */
    treasuryTopUp?(state: DistributionState, companyId: string, revenue: number): number | undefined
}
export function dividendEntitlements(
    state: FinancialState,
    companyId: string,
    recipient: (certificate: Extract<Certificate, { kind: 'share' | 'short' }>) => Owner | undefined
): DividendEntitlement[] {
    const result: DividendEntitlement[] = []
    for (const certificate of state.certificates) {
        if (certificate.kind === 'private' || certificate.companyId !== companyId) continue
        const owner = recipient(certificate)
        if (!owner) continue
        const shares = signedShares(certificate)
        const previous = result.find((entry) => sameOwner(entry.owner, owner))
        if (previous) previous.shares += shares
        else result.push({ owner: { ...owner }, shares })
    }
    return result.filter((entry) => entry.shares)
}
export class EarningsDistribution {
    constructor(
        private readonly state: DistributionState,
        readonly rules: EarningsRules,
        private readonly receivership?: ReceivershipRules
    ) {}
    /** The choices open to the company: the title's, or a receiver's one. */
    choices(companyId: string): EarningsChoice[] {
        const choices = this.rules.choices(this.state, companyId)
        if (!this.receivership || !inReceivership(this.state, companyId)) return choices
        const choice = this.receivership.earningsChoice(this.state, companyId)
        assert(choices.includes(choice), 'A receiver takes one of its earnings choices')
        return [choice]
    }
    /** The choice that needs no decision: a receiver's, the title's, or withholding nothing. */
    automaticChoice(companyId: string): EarningsChoice | undefined {
        const choices = this.choices(companyId)
        if (this.receivership && inReceivership(this.state, companyId)) return choices[0]
        const titleChoice = this.rules.automaticChoice?.(this.state, companyId)
        if (titleChoice) {
            assert(choices.includes(titleChoice), 'An automatic choice is one of the choices')
            return titleChoice
        }
        return this.state.routeStep?.result?.revenue === 0 &&
            this.state.routeStep.result.routes.length === 0 &&
            choices.includes('withhold')
            ? 'withhold'
            : undefined
    }
    canAct(playerId: string | undefined, companyId: string): boolean {
        return (
            this.state.routeStep?.companyId === companyId &&
            !!this.state.routeStep.result &&
            !this.state.earningsDistribution &&
            !getCompany(this.state, companyId).closed &&
            actsFor(this.state, playerId, companyId)
        )
    }
    /** The revenue the company may decide apart from the rest, where the run has both. */
    separateRevenue(companyId: string): number {
        const result = this.state.routeStep?.result
        const separate = this.rules.separateRevenue?.(this.state, companyId) ?? 0
        return result && separate > 0 && separate < result.revenue ? separate : 0
    }
    evaluate(
        companyId: string,
        choice: EarningsChoice,
        separateChoice?: EarningsChoice
    ): { details: EarningsDetails; reason?: never } | { details?: never; reason: string } {
        const result = this.state.routeStep?.result
        if (
            !result ||
            result.companyId !== companyId ||
            this.state.earningsDistribution ||
            getCompany(this.state, companyId).closed
        )
            return { reason: 'This company is not distributing earnings.' }
        if (!this.choices(companyId).includes(choice))
            return { reason: 'This distribution choice is not available.' }
        const topUp =
            choice === 'top-up'
                ? (this.rules.treasuryTopUp?.(this.state, companyId, result.revenue) ?? 0)
                : 0
        if (choice === 'top-up' && !topUp)
            return { reason: 'The treasury cannot top up this revenue.' }
        const separate = this.separate(companyId, choice, separateChoice)
        if (separate && 'reason' in separate) return separate
        const deducted = Math.min(
            result.revenue,
            this.rules.revenueDeduction?.(this.state, companyId) ?? 0
        )
        const added = this.rules.revenueAddition?.(this.state, companyId) ?? 0
        assert(Number.isSafeInteger(added) && added >= 0, 'A revenue addition is a whole amount')
        const revenue = result.revenue - deducted + added + topUp,
            retained = this.rules.retainedRevenue(this.state, companyId, choice, revenue, separate)
        const count = this.rules.shareCount(this.state, companyId)
        assert(count > 0 && Number.isInteger(count), 'Dividends require a positive share count')
        assert(
            Number.isInteger(retained) && retained >= 0 && retained <= revenue,
            'Invalid retained revenue'
        )
        const base = this.rules.roundDividend(this.state, companyId, (revenue - retained) / count, {
            choice,
            revenue
        })
        const effect = this.rules.marketEffect(this.state, companyId, {
            choice,
            revenue,
            retained,
            baseDividendPerShare: base
        })
        const dividendPerShare = base + effect.bonusPerShare
        assert(
            Number.isInteger(dividendPerShare) && dividendPerShare >= 0,
            'Dividends must be whole currency units'
        )
        const payments: CashPayment[] = []
        const charges: CashPayment[] = []
        this.addPayment(payments, { kind: 'company', companyId }, retained)
        for (const entitlement of this.rules.entitlements(this.state, companyId)) {
            const amount =
                this.rules.holderDividend?.(this.state, companyId, {
                    shares: entitlement.shares,
                    choice,
                    revenue
                }) ?? entitlement.shares * dividendPerShare
            if (amount >= 0) this.addPayment(payments, entitlement.owner, amount)
            else
                charges.push({
                    from: { ...entitlement.owner },
                    to: { kind: 'bank' },
                    amount: -amount
                })
        }
        const total = payments.reduce((sum, payment) => sum + payment.amount, 0)
        return {
            details: {
                companyId,
                choice,
                revenue: result.revenue,
                retained,
                dividendPerShare,
                bonusPerShare: effect.bonusPerShare,
                bankAdjustment: total - revenue,
                payments,
                ...(charges.length ? { charges } : {}),
                ...(effect.move ? { marketMove: effect.move } : {}),
                ...(topUp ? { topUp } : {}),
                ...(separate ? { separate } : {}),
                ...(deducted ? { deducted } : {}),
                ...(added ? { added } : {})
            }
        }
    }
    private separate(
        companyId: string,
        choice: EarningsChoice,
        separateChoice: EarningsChoice | undefined
    ): SeparateEarnings | { reason: string } | undefined {
        if (separateChoice === undefined) return undefined
        const revenue = this.separateRevenue(companyId)
        if (!revenue) return { reason: 'This run has no revenue to decide apart.' }
        if (
            choice === 'top-up' ||
            separateChoice === 'top-up' ||
            !this.choices(companyId).includes(separateChoice)
        )
            return { reason: 'This distribution choice is not available.' }
        return { choice: separateChoice, revenue }
    }
    private addPayment(payments: CashPayment[], owner: Owner, amount: number): void {
        if (!amount || owner.kind === 'bank') return
        const previous = payments.find((payment) => sameOwner(payment.to, owner))
        if (previous) previous.amount += amount
        else payments.push({ from: { kind: 'bank' }, to: { ...owner }, amount })
    }
}

const AfterEarningsStates = [
    // A company whose own earnings take its price to zero closes before its turn moves on.
    'ClosingOperatingCorporation',
    'BuyingTrains',
    'FundingTrain',
    'Bankrupt',
    'GameOver',
    'AdvancingPhase',
    'DiscardingTrains',
    'RepayingLoans',
    'RaisingCash'
]
export function validateEarningsDistribution(
    state: EarningsState & {
        machineState: string
        routeStep?: { result?: { companyId: string; revenue: number } }
        trainPurchaseStep?: { companyId: string }
    },
    operatingInterruptions: readonly string[] = []
): void {
    const earnings = state.earningsDistribution
    if (!earnings) return
    assert(
        (AfterEarningsStates.includes(state.machineState) ||
            operatingInterruptions.includes(state.machineState)) &&
            earnings.companyId === state.routeStep?.result?.companyId &&
            earnings.revenue === state.routeStep.result.revenue &&
            (!state.trainPurchaseStep || state.trainPurchaseStep.companyId === earnings.companyId),
        'Earnings must match the completed train run and current company'
    )
}
