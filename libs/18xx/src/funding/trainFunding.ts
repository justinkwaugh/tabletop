import { settleCashPayments } from '../finance/cashPayments.js'
import { stockStateCopies } from '../stock/stockState.js'
import { stateWith } from '../game/stateWith.js'
import * as Type from 'typebox'
import { assert, assertExists } from '@tabletop/common'
import {
    Owner,
    cashOwnedBy,
    controllingOwner,
    getCompany,
    sameOwner,
    sharesOwned
} from '../finance/finance.js'
import {
    TrainPurchase,
    TrainPurchaseDetails,
    ownsRequiredTrain,
    type TrainRules
} from '../trains/trainPurchase.js'
import {
    evaluateShareDisposal,
    applyShareSale,
    extendingSaleTerms,
    saleBlockAfter,
    type ShareSaleDetails
} from '../stock/shareSale.js'
import { ProtectingPriceState } from '../stock/priceProtection.js'
import { RedeemingSoldSharesState } from '../stock/soldShareRedemption.js'
import { SaleBlockTerms } from '../stock/stockTurn.js'
import type { RepeatSales, StockRules, ShareSaleTerms } from '../stock/stockRules.js'
import type { CompanyDecisionState } from '../privates/companyDecision.js'
import type { EliminationRules } from './elimination.js'
import type { OperatingState } from '../operating/operatingSet.js'

export const TrainFunding = Type.Object(
    {
        purchase: TrainPurchaseDetails,
        playerId: Type.String(),
        contributors: Type.Array(Owner),
        sales: Type.Array(
            Type.Object(
                {
                    seller: Owner,
                    companyId: Type.String(),
                    // Stored games from before this stopped being recorded may hold it; never read.
                    shares: Type.Optional(Type.Unsafe<never>(Type.Integer({ minimum: 1 }))),
                    /** The block later sales of the company extend, where the title extends them. */
                    block: Type.Optional(SaleBlockTerms)
                },
                { additionalProperties: false }
            )
        )
    },
    { additionalProperties: false }
)
export type TrainFunding = Type.Static<typeof TrainFunding>
export const Bankruptcy = Type.Object(
    { companyId: Type.String(), playerId: Type.String(), shortfall: Type.Integer({ minimum: 1 }) },
    { additionalProperties: false }
)
export type Bankruptcy = Type.Static<typeof Bankruptcy>
export const FundingFields = {
    trainFunding: Type.Optional(TrainFunding),
    bankruptcy: Type.Optional(Bankruptcy)
}
export type FundingState = CompanyDecisionState & Type.Static<Type.TObject<typeof FundingFields>>
export interface TrainFundingRules {
    /**
     * What follows a funding sale. Funding previews run it on a shallow copy of the state, so it
     * replaces nested state it changes.
     */
    afterShareSale?(state: FundingState, details: ShareSaleDetails): void
    includeMarketTrains: boolean
    /** A second sale of a company in the same funding. */
    repeatSales?: RepeatSales
    contributors(state: FundingState, companyId: string): Owner[]
    /**
     * Terms for issuing the company's treasury shares, given how many it holds; it issues
     * `maximumShares` of them, as one block.
     */
    issuanceTerms(
        state: FundingState,
        companyId: string,
        shares: number
    ): ShareSaleTerms | undefined
    /**
     * The treasury's shares are issued only once its contributors' cash and sales are spent, as
     * 1839's director sells them last (§8.4.1); before anything else unless given.
     */
    issuesLast?: true
    /** The purchases the funding may be for, from every offer; the cheapest unless given. */
    fundablePurchases?(
        state: FundingState,
        companyId: string,
        offers: readonly TrainPurchaseDetails[]
    ): TrainPurchaseDetails[]
    /** Whether a legal sale may raise funds; every legal sale unless given. */
    permitsSale?(state: FundingState, details: ShareSaleDetails): boolean
    /** How a player whose funding is exhausted leaves the game; without it, bankruptcy ends it. */
    elimination?: EliminationRules
    /**
     * How a company whose funding is exhausted fails while its president plays on, as 1849's
     * corporation closes (§10.7); it takes the place of bankruptcy and elimination.
     */
    insolvency?: InsolvencyRules
    saleTerms(
        state: FundingState,
        companyId: string,
        shares: number,
        seller: Owner
    ): ShareSaleTerms | string
    protectsPresidency(companyId: string, operatingCompanyId: string): boolean
    requiredSaleShares(state: FundingState, seller: Owner, companyId: string): number
    /**
     * Whether a company that owns a train may still have its contributors help buy the cheapest
     * one. Such help comes from their cash alone, with no issuance or share sales, and is offered
     * only when that cash covers the price.
     */
    voluntaryFunding?(state: FundingState, companyId: string): boolean
    /**
     * A contributor whose cash and share sales are spent borrows what is still short rather than
     * fail, the title recording the debt, as an 1822 director takes a loan (§5.17.2). The money
     * is not the bank's (§4.2.4).
     */
    recordLoan?(state: FundingState, owner: Owner, amount: number): void
    /**
     * A contributor who could still sell shares may borrow instead, as an 1880 director who
     * will not sell takes the debt (§X Forced Train Purchase); with `recordLoan` only.
     */
    salesOptional?: true
}
/**
 * A failing company's end, recorded in the bankruptcy Action under the title's own schema. The
 * company's turn then ends. Where the title offers its president choices, such as 1849's bank
 * loan or leaving the game, the president makes one in declaring the failure.
 */
export interface InsolvencyRules<Changes extends Type.TObject = Type.TObject> {
    schema: Changes
    choices(state: FundingState, bankruptcy: Bankruptcy): readonly string[]
    fail(
        state: FundingState & OperatingState,
        bankruptcy: Bankruptcy,
        choice: string | undefined
    ): Type.Static<Changes>
}

/** The bankruptcy an exhausted funding would declare. */
export function fundingBankruptcy(state: FundingState, shortfall: number): Bankruptcy {
    assertExists(state.trainFunding, 'Bankruptcy requires active train funding')
    return {
        companyId: state.trainFunding.purchase.companyId,
        playerId: state.trainFunding.playerId,
        shortfall
    }
}

/** The choices the president of an insolvent company has, if the funding is exhausted. */
export function insolvencyChoices(
    state: FundingState,
    rules: TrainFundingRules,
    choice: FundingChoice
): readonly string[] {
    return choice.kind === 'bankrupt' && rules.insolvency
        ? rules.insolvency.choices(state, fundingBankruptcy(state, choice.shortfall))
        : []
}

export type FundingChoice =
    | { kind: 'issue'; details: ShareSaleDetails }
    | { kind: 'contribute'; owner: Owner; amount: number; borrowed?: number }
    | {
          kind: 'sell'
          owner: Owner
          sales: ShareSaleDetails[]
          /** The contribution the owner may make instead, borrowing what their cash lacks. */
          borrowInstead?: { amount: number; borrowed: number }
      }
    | { kind: 'buy'; purchase: TrainPurchaseDetails }
    | { kind: 'bankrupt'; shortfall: number }

function cheapestOffers(offers: readonly TrainPurchaseDetails[]): TrainPurchaseDetails[] {
    const price = Math.min(...offers.map((offer) => offer.price))
    return offers.filter((offer) => offer.price === price)
}
export class EmergencyTrainFunding {
    constructor(
        private readonly state: FundingState,
        private readonly rules: TrainFundingRules,
        private readonly stocks: StockRules,
        private readonly trains: TrainRules
    ) {}
    canAct(playerId: string): boolean {
        return (
            this.state.machineState === 'FundingTrain' &&
            this.state.trainFunding?.playerId === playerId &&
            this.state.activePlayerIds.includes(playerId)
        )
    }
    applySale(details: ShareSaleDetails): void {
        assertExists(this.state.trainFunding, 'Funding sale requires active train funding')
        const funding = this.state.trainFunding
        const extendsBlocks = this.extendsBlocks(details.seller)
        const records = details.sales.map((sale) => {
            const previous = this.fundingSale(details.seller, sale.companyId)
            const block = extendsBlocks
                ? saleBlockAfter(this.state, this.saleTerms, details.seller, sale, previous?.block)
                : undefined
            return { companyId: sale.companyId, previous, block }
        })
        applyShareSale(this.state, details)
        this.rules.afterShareSale?.(this.state, details)
        if (this.rules.repeatSales === 'separate') return
        for (const { companyId, previous, block } of records) {
            if (!previous)
                funding.sales.push({ seller: details.seller, companyId, ...(block && { block }) })
            else if (block) previous.block = block
        }
    }
    purchases(): TrainPurchaseDetails[] {
        const companyId = this.state.trainPurchaseStep?.companyId
        if (!companyId || getCompany(this.state, companyId).closed) return []
        const voluntary = this.voluntary(companyId)
        if (
            voluntary
                ? !this.rules.voluntaryFunding?.(this.state, companyId)
                : !this.trains.requiresTrain(this.state, companyId) &&
                  !this.trains.mayRequireTrain?.(this.state, companyId)
        )
            return []
        const projected = stateWith(this.state, {
            cash: this.state.cash.map((cash) =>
                sameOwner(cash.owner, { kind: 'company', companyId })
                    ? { ...cash, amount: 'unlimited' as const }
                    : cash
            )
        })
        const purchase = new TrainPurchase(projected, this.trains)
        const offers = [
            ...purchase
                .offers()
                .flatMap((offer) => (offer.evaluation.details ? [offer.evaluation.details] : [])),
            ...(this.rules.includeMarketTrains
                ? purchase.marketOffers().flatMap((offer) => (offer.details ? [offer.details] : []))
                : [])
        ]
        const treasury = this.cash({ kind: 'company', companyId })
        if (voluntary) {
            const cheapest = cheapestOffers(offers)
            const price = cheapest[0]?.price
            if (price === undefined || treasury >= price) return []
            const raised = this.rules
                .contributors(this.state, companyId)
                .reduce((total, owner) => total + this.cash(owner), treasury)
            return raised < price ? [] : cheapest
        }
        const fundable = this.rules.fundablePurchases
            ? this.rules.fundablePurchases(this.state, companyId, offers)
            : cheapestOffers(offers)
        return fundable.filter((offer) => offer.price > treasury)
    }
    preview(purchase: TrainPurchaseDetails) {
        const state: FundingState = stateWith(this.state, {
            ...stockStateCopies(this.state),
            operatingSet: this.state.operatingSet
                ? structuredClone(this.state.operatingSet)
                : undefined,
            trainFunding: this.state.trainFunding
                ? structuredClone(this.state.trainFunding)
                : this.begin(purchase)
        })
        const funding = new EmergencyTrainFunding(state, this.rules, this.stocks, this.trains)
        const contributions: { owner: Owner; amount: number; borrowed?: number }[] = []
        let treasuryProceeds = 0
        while (true) {
            const next = funding.next()
            if (next.kind === 'issue') {
                treasuryProceeds += next.details.proceeds
                funding.applySale(next.details)
            } else if (next.kind === 'contribute') {
                contributions.push({
                    owner: next.owner,
                    amount: next.amount,
                    ...(next.borrowed ? { borrowed: next.borrowed } : {})
                })
                if (next.borrowed) lendCash(state, next.owner, next.borrowed)
                settleCashPayments(state, [
                    {
                        from: next.owner,
                        to: { kind: 'company', companyId: purchase.companyId },
                        amount: next.amount
                    }
                ])
            } else {
                return {
                    contributions,
                    treasuryProceeds,
                    requiresSales: next.kind === 'sell',
                    choice: next,
                    amountToRaise:
                        next.kind === 'sell'
                            ? Math.max(0, funding.shortfall() - funding.cash(next.owner))
                            : funding.shortfall()
                }
            }
        }
    }
    begin(purchase: TrainPurchaseDetails): TrainFunding {
        const player = controllingOwner(this.state, purchase.companyId)
        assertExists(player, 'Train funding requires a controlling owner')
        const contributors = this.rules.contributors(this.state, purchase.companyId)
        assert(
            contributors.length > 0 &&
                contributors.every(
                    (owner, index) =>
                        owner.kind !== 'bank' &&
                        !sameOwner(owner, { kind: 'company', companyId: purchase.companyId }) &&
                        !contributors.slice(0, index).some((other) => sameOwner(owner, other))
                ),
            'Funding owners must be distinct'
        )
        return { purchase, playerId: player.playerId, contributors, sales: [] }
    }
    shortfall(): number {
        const funding = this.state.trainFunding
        assertExists(funding, 'Train funding is not active')
        return Math.max(
            0,
            funding.purchase.price -
                this.cash({ kind: 'company', companyId: funding.purchase.companyId })
        )
    }
    next(): FundingChoice {
        const funding = this.state.trainFunding
        assertExists(funding, 'Train funding is not active')
        const companyId = funding.purchase.companyId
        const treasury: Owner = { kind: 'company', companyId }
        const shortfall = this.shortfall()
        const voluntary = this.voluntary(companyId)
        const issuance = () => {
            if (!shortfall || voluntary) return undefined
            const held = sharesOwned(this.state, companyId, treasury)
            const terms = held ? this.rules.issuanceTerms(this.state, companyId, held) : undefined
            const shares = Math.min(held, terms?.maximumShares ?? 0)
            if (!terms || shares <= 0) return undefined
            const result = evaluateShareDisposal(this.state, treasury, [{ companyId, shares }], {
                ...this.stocks,
                saleTerms: () => terms
            })
            assert(result.details, result.reason ?? 'Required treasury issuance is unavailable')
            return { kind: 'issue' as const, details: result.details }
        }
        const first = this.rules.issuesLast ? undefined : issuance()
        if (first) return first
        for (const owner of funding.contributors) {
            const required = voluntary ? [] : this.sales(owner, true)
            if (required.length) return { kind: 'sell', owner, sales: required }
            if (!shortfall) continue
            const cash = this.cash(owner)
            if (cash < shortfall && !voluntary) {
                const sales = this.sales(owner, false)
                if (sales.length)
                    return this.rules.salesOptional && this.rules.recordLoan
                        ? {
                              kind: 'sell',
                              owner,
                              sales,
                              borrowInstead: { amount: shortfall, borrowed: shortfall - cash }
                          }
                        : { kind: 'sell', owner, sales }
            }
            if (cash < shortfall && this.rules.recordLoan && !voluntary)
                return { kind: 'contribute', owner, amount: shortfall, borrowed: shortfall - cash }
            const amount = Math.min(shortfall, cash)
            if (amount) return { kind: 'contribute', owner, amount }
        }
        const last = this.rules.issuesLast ? issuance() : undefined
        if (last) return last
        return shortfall
            ? { kind: 'bankrupt', shortfall }
            : { kind: 'buy', purchase: funding.purchase }
    }
    /** Whether the company being funded already owns a train, so needs none. */
    voluntary(companyId: string): boolean {
        return ownsRequiredTrain(this.state, this.trains, companyId)
    }
    /**
     * Whether the company may end its turn without the funded train: it owns one already, or it
     * only may count as obliged to (``TrainRules.mayRequireTrain``).
     */
    optional(companyId: string): boolean {
        return this.voluntary(companyId) || !this.trains.requiresTrain(this.state, companyId)
    }
    private cash(owner: Owner): number {
        const amount = cashOwnedBy(this.state, owner)
        assert(typeof amount === 'number', 'Funding requires a finite balance sheet')
        return amount
    }
    /** Whether the owner's sales extend blocks: a contributor's, never the treasury's issuance. */
    private extendsBlocks(seller: Owner): boolean {
        return (
            this.rules.repeatSales === 'extend-block' &&
            !!this.state.trainFunding?.contributors.some((owner) => sameOwner(owner, seller))
        )
    }
    /** The record of the seller's earlier sale of the company in this funding, if any. */
    private fundingSale(
        seller: Owner,
        companyId: string
    ): TrainFunding['sales'][number] | undefined {
        return this.state.trainFunding?.sales.find(
            (sale) => sameOwner(sale.seller, seller) && sale.companyId === companyId
        )
    }
    private readonly saleTerms: StockRules['saleTerms'] = (_state, companyId, shares, seller) =>
        this.rules.saleTerms(this.state, companyId, shares, seller)
    private sales(owner: Owner, requiredOnly: boolean): ShareSaleDetails[] {
        const funding = this.state.trainFunding!
        const shortfall = this.shortfall()
        return this.state.companies.flatMap((company) => {
            const required = this.rules.requiredSaleShares(this.state, owner, company.id)
            if (requiredOnly && !required) return []
            const previous =
                this.rules.repeatSales === 'separate'
                    ? undefined
                    : this.fundingSale(owner, company.id)
            const soldOnce = previous && !previous.block
            if (soldOnce) return []
            const owned = sharesOwned(this.state, company.id, owner)
            const results: ShareSaleDetails[] = []
            for (let shares = 1; shares <= owned; shares++) {
                const result = evaluateShareDisposal(
                    this.state,
                    owner,
                    [{ companyId: company.id, shares }],
                    {
                        market: this.stocks.market,
                        charters: this.stocks.charters,
                        presidencyCandidates: this.stocks.presidencyCandidates,
                        presidentless: this.stocks.presidentless,
                        holdsMarketMove: this.stocks.holdsMarketMove,
                        saleTerms: previous?.block
                            ? extendingSaleTerms(this.saleTerms, previous.block)
                            : this.saleTerms
                    }
                )
                if (
                    !result.details ||
                    result.details.sales.some(
                        (sale) =>
                            sale.presidency &&
                            this.rules.protectsPresidency(
                                sale.companyId,
                                funding.purchase.companyId
                            )
                    ) ||
                    this.rules.permitsSale?.(this.state, result.details) === false
                )
                    continue
                if (required) {
                    const projected = stateWith(this.state, stockStateCopies(this.state))
                    applyShareSale(projected, result.details)
                    if (this.rules.requiredSaleShares(projected, owner, company.id)) continue
                }
                if (
                    results.some(
                        (smaller) => smaller.proceeds >= Math.max(0, shortfall - this.cash(owner))
                    )
                )
                    continue
                results.push(result.details)
            }
            return results
        })
    }
}

/** Puts borrowed money in a contributor's hand; it comes from no one's cash. */
export function lendCash(state: Pick<FundingState, 'cash'>, owner: Owner, amount: number): void {
    const cash = state.cash.find((entry) => sameOwner(entry.owner, owner))
    assert(typeof cash?.amount === 'number', 'A borrower holds a finite amount of cash')
    cash.amount += amount
}

/** Whether the company is buying the train its funding has raised the price of. */
export function completesFundedPurchase(
    state: Pick<FundingState, 'trainFunding'> & { machineState: string },
    companyId: string
): boolean {
    return (
        state.machineState === 'FundingTrain' &&
        state.trainFunding?.purchase.companyId === companyId
    )
}

export function validateTrainFunding(state: {
    machineState: string
    trainFunding?: TrainFunding
    bankruptcy?: Bankruptcy
    trainPurchaseStep?: { companyId: string }
    players: readonly { playerId: string }[]
}): void {
    const funding = state.trainFunding
    if (funding) {
        assert(
            [
                'FundingTrain',
                'Bankrupt',
                'GameOver',
                ProtectingPriceState,
                RedeemingSoldSharesState
            ].includes(state.machineState) &&
                funding.purchase.companyId === state.trainPurchaseStep?.companyId,
            'Funding must belong to the operating train purchase'
        )
        assert(
            state.players.some((player) => player.playerId === funding.playerId),
            'Unknown funding player'
        )
        assert(
            funding.contributors.every(
                (owner, index, owners) =>
                    !owners.slice(0, index).some((other) => sameOwner(owner, other))
            ),
            'Duplicate funding owner'
        )
    }
    assert(
        state.machineState === 'GameOver' ||
            // Presidents decide on what a bankrupt seller sold before the game ends.
            state.machineState === ProtectingPriceState ||
            (state.machineState === 'Bankrupt') === Boolean(state.bankruptcy),
        'Bankruptcy must match the terminal state'
    )
    assert(state.machineState !== 'FundingTrain' || funding, 'Missing train funding')
}
