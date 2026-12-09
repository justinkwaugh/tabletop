import {
    ShareSaleDetails,
    applyShareSale,
    controllingOwner,
    currentDebt,
    evaluateShareDisposal,
    finiteCashOwnedBy,
    ownsNoTrain,
    reorderPendingOperatingCompanies,
    settleCashPayments,
    settleCurrentDebt,
    sharesOwned,
    stepAction,
    titleAction,
    type ActionDefinition,
    type StepAction
} from '@tabletop/18xx'
import { ActionSource, assert, assertExists, type HydratedAction } from '@tabletop/common'
import * as Type from 'typebox'
import { companyOrder1839 } from './order.js'
import { PayingFeeState, type HydratedState1839 } from './state.js'
import { StockRules1839, shareSaleTerms1839 } from './stock.js'
import { TrainDepot1839 } from './trains.js'
import { TrainRules1839 } from './trainRules.js'

const Id = Type.String({ minLength: 1 })

/** What the company is short of for a fee or a train it must buy (§8.4). */
export function treasuryShortfall(
    state: HydratedState1839
): { companyId: string; amount: number } | undefined {
    const owed = emergencyCost(state)
    if (!owed) return undefined
    const treasury = finiteCashOwnedBy(state, { kind: 'company', companyId: owed.companyId })
    return treasury < owed.amount
        ? { companyId: owed.companyId, amount: owed.amount - treasury }
        : undefined
}

function emergencyCost(
    state: HydratedState1839
): { companyId: string; amount: number } | undefined {
    const fee = state.companyFee
    if (state.machineState === PayingFeeState)
        return fee && !fee.paid ? { companyId: fee.companyId, amount: fee.amount } : undefined
    if (state.machineState === 'RaisingCash') {
        const debt = currentDebt(state)
        return fee && debt ? { companyId: fee.companyId, amount: debt.amount } : undefined
    }
    const companyId = state.trainPurchaseStep?.companyId
    if (state.machineState !== 'BuyingTrains' || !companyId || !ownsNoTrain(state, companyId))
        return undefined
    const prices = TrainRules1839.availableDefinitions(state)
        .filter((id) => !TrainRules1839.limitReason?.(state, companyId, id))
        .map((id) => TrainDepot1839.trainDefinition(id).price)
    return prices.length ? { companyId, amount: Math.min(...prices) } : undefined
}

/** The sale of so many of the company's treasury shares, no more than its shortfall needs. */
export function treasurySale(
    state: HydratedState1839,
    shares: number
): ShareSaleDetails | undefined {
    const shortfall = treasuryShortfall(state)
    if (!shortfall) return undefined
    const { companyId } = shortfall
    const seller = { kind: 'company' as const, companyId }
    const { details } = evaluateShareDisposal(state, seller, [{ companyId, shares }], {
        ...StockRules1839,
        saleTerms: shareSaleTerms1839,
        holdsMarketMove: () => false
    })
    return details && (shares - 1) * details.sales[0].price < shortfall.amount ? details : undefined
}

/** Every number of treasury shares the director may sell toward the shortfall. */
export function treasurySales(state: HydratedState1839): ShareSaleDetails[] {
    const companyId = treasuryShortfall(state)?.companyId
    if (!companyId) return []
    const held = sharesOwned(state, companyId, { kind: 'company', companyId })
    return Array.from({ length: held }, (_, index) => treasurySale(state, index + 1)).flatMap(
        (details) => details ?? []
    )
}

/** The company pays what its director is raising for its fee, as far as its cash goes. */
function payDebt(state: HydratedState1839, companyId: string): void {
    const debt = currentDebt(state)
    assertExists(debt, 'A debt is being raised')
    const company = { kind: 'company' as const, companyId }
    const amount = Math.min(debt.amount, finiteCashOwnedBy(state, company))
    settleCashPayments(state, [{ from: company, to: { kind: 'bank' }, amount }])
    debt.amount -= amount
    if (!debt.amount) settleCurrentDebt(state)
}

const SellTreasurySharesAction = titleAction('SellTreasuryShares', {
    companyId: Id,
    shares: Type.Integer({ minimum: 1 }),
    expectedProceeds: Type.Integer({ minimum: 1 }),
    metadata: Type.Optional(ShareSaleDetails)
})
export const SellTreasuryShares = SellTreasurySharesAction.schema
export type SellTreasuryShares = Type.Static<typeof SellTreasuryShares>
export const isSellTreasuryShares = SellTreasurySharesAction.is

/** A director sells their company's treasury shares toward what it must pay (§8.4.1). */
export class HydratedSellTreasuryShares
    extends SellTreasurySharesAction.Base
    implements SellTreasuryShares
{
    declare type: 'SellTreasuryShares'
    declare playerId: string
    declare companyId: string
    declare shares: number
    declare expectedProceeds: number
    declare metadata?: ShareSaleDetails
    isValid(state: HydratedState1839): boolean {
        return (
            this.source === ActionSource.User &&
            controllingOwner(state, this.companyId)?.playerId === this.playerId &&
            treasuryShortfall(state)?.companyId === this.companyId &&
            treasurySale(state, this.shares)?.proceeds === this.expectedProceeds
        )
    }
    apply(state: HydratedState1839): void {
        const details = treasurySale(state, this.shares)
        assert(
            this.isValid(state) && details,
            'Only its director sells a company’s treasury shares'
        )
        applyShareSale(state, details)
        reorderPendingOperatingCompanies(state, companyOrder1839(state))
        if (state.machineState === 'RaisingCash') payDebt(state, this.companyId)
        this.metadata = details
    }
}

export const TreasurySaleActions1839: ActionDefinition[] = [
    SellTreasurySharesAction.define((action) => new HydratedSellTreasuryShares(action))
]

function isHydratedSell(action: HydratedAction): action is HydratedSellTreasuryShares {
    return action instanceof HydratedSellTreasuryShares
}

export const sellTreasuryShares: StepAction<HydratedState1839> = stepAction(
    'SellTreasuryShares',
    isHydratedSell,
    (state, playerId) => {
        const companyId = treasuryShortfall(state)?.companyId
        return (
            !!companyId &&
            controllingOwner(state, companyId)?.playerId === playerId &&
            treasurySales(state).length > 0
        )
    }
)
