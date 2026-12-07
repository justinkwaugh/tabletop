import { assertExists, type GameAction } from '@tabletop/common'
import type { FinancialState, StopRights } from '@tabletop/18xx'
import type { BankRight } from '../bank/bankPurchases.js'
import type { BaseSession } from './moduleSession.js'

/** How the bank card lists the title's tokens, and what a purchase costs the company beside cash. */
export type StopRightsSale = {
    rights: Pick<StopRights, 'bankSale'>
    name: string
    note: string
}

type StopRightsSession = {
    readonly canChooseAction: boolean
    readonly validActionTypes: readonly string[]
    readonly gameState: FinancialState & { trackStep?: { companyId: string } }
    applyAction: BaseSession['applyAction']
}

/** Buying a token for a stop that needs one, as 1832's coal fields and 1850's Mesabi Range do. */
export class StopRightsActions {
    readonly canBuy: boolean = $derived.by(
        () =>
            this.session.canChooseAction && this.session.validActionTypes.includes(this.actionType)
    )
    /** The tokens the bank sells, named as the title names them. */
    readonly bankRights: readonly BankRight[] = $derived.by(() => {
        const sale = this.sale.rights.bankSale(this.session.gameState)
        if (!sale) return []
        const purchases = this.canBuy
            ? [{ label: 'Buy', price: sale.price, note: this.sale.note, buy: () => this.buy() }]
            : []
        return [{ id: this.actionType, name: this.sale.name, ...sale, purchases }]
    })
    constructor(
        private readonly session: StopRightsSession,
        private readonly actionType: string,
        private readonly createAction: (companyId: string) => GameAction,
        private readonly sale: StopRightsSale
    ) {}
    async buy(): Promise<void> {
        const companyId = this.session.gameState.trackStep?.companyId
        assertExists(companyId, 'A stop’s tokens are bought in the track step')
        await this.session.applyAction(this.createAction(companyId))
    }
}
