import * as Type from 'typebox'
import type { Owner } from '../finance/finance.js'
import type { StockState } from './stockState.js'
import type { StockRules } from './stockRules.js'
import type { ShareCertificate } from './sharePurchase.js'

export const StockTurnPurchase = Type.Object(
    {
        kind: Type.Union([Type.Literal('share'), Type.Literal('start'), Type.Literal('private')]),
        companyId: Type.String(),
        poolId: Type.Optional(Type.String())
    },
    { additionalProperties: false }
)
export type StockTurnPurchase = Type.Static<typeof StockTurnPurchase>

export const StockTurnPurchaseFields = {
    stockTurnPurchases: Type.Optional(Type.Array(StockTurnPurchase))
}
export type StockTurnPurchaseState = { stockTurnPurchases?: StockTurnPurchase[] }

export interface MultipleBuyRules {
    /**
     * Whether a further share of the company may follow the buyer's earlier purchases in the turn,
     * which the family has already limited to that company's shares and privates.
     */
    allowsAnother(
        state: StockState,
        certificate: ShareCertificate,
        earlier: readonly StockTurnPurchase[],
        buyer: Owner
    ): boolean
}

export function furtherShareAllowed(
    state: StockState & StockTurnPurchaseState,
    certificate: ShareCertificate,
    rules: StockRules,
    buyer: Owner
): boolean {
    const earlier = state.stockTurnPurchases ?? []
    return (
        !!rules.multipleBuys &&
        earlier.every(
            (purchase) =>
                purchase.kind === 'private' ||
                (purchase.kind === 'share' && purchase.companyId === certificate.companyId)
        ) &&
        rules.multipleBuys.allowsAnother(state, certificate, earlier, buyer)
    )
}

export function recordTurnPurchase(
    state: StockState & StockTurnPurchaseState,
    rules: StockRules,
    purchase: StockTurnPurchase
): void {
    if (recordsTurnPurchases(rules))
        state.stockTurnPurchases = [...(state.stockTurnPurchases ?? []), purchase]
}

/** Whether the title keeps a turn's purchases. */
export function recordsTurnPurchases(
    rules: Pick<StockRules, 'multipleBuys' | 'recordsTurnPurchases'>
): boolean {
    return !!rules.multipleBuys || !!rules.recordsTurnPurchases
}

export function clearTurnPurchases(state: StockState & StockTurnPurchaseState): void {
    delete state.stockTurnPurchases
}
