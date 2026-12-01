import { ActionSource, assert } from '@tabletop/common'
import * as Type from 'typebox'
import {
    finiteCashOwnedBy,
    playerLoan,
    repayPlayerLoan,
    systemEvent,
    type HydratedEighteenXXState
} from '@tabletop/18xx'
import { PlayerLoanRules1848 } from './receivership.js'
import { requireState1848 } from './state.js'

/** A player who owes the bank and has cash to pay it with (§5.5.3). */
export function indebtedPlayerWithCash(stateObject: object): string | undefined {
    const state = requireState1848(stateObject)
    return state.playerLoans.find(
        ({ playerId }) => finiteCashOwnedBy(state, { kind: 'player', playerId }) > 0
    )?.playerId
}

const RepayDebtAction = systemEvent('RepayDebt', {
    debtorId: Type.String({ minLength: 1 }),
    metadata: Type.Optional(
        Type.Object(
            { paid: Type.Integer({ minimum: 1 }), remaining: Type.Integer({ minimum: 0 }) },
            { additionalProperties: false }
        )
    )
})
export const RepayDebt = RepayDebtAction.schema
export const isRepayDebt = RepayDebtAction.is

/** A director who borrowed compensation repays it from their income at once (§5.5.3). */
export class HydratedRepayDebt extends RepayDebtAction.Base {
    declare debtorId: string
    declare metadata?: Type.Static<typeof RepayDebt>['metadata']
    apply(stateObject: HydratedEighteenXXState): void {
        const state = requireState1848(stateObject)
        assert(
            this.source === ActionSource.System && indebtedPlayerWithCash(state) === this.debtorId,
            'Only a player owing the bank, with cash, repays it'
        )
        const paid = Math.min(
            playerLoan(state, this.debtorId),
            finiteCashOwnedBy(state, { kind: 'player', playerId: this.debtorId })
        )
        repayPlayerLoan(state, PlayerLoanRules1848, this.debtorId, paid)
        this.metadata = { paid, remaining: playerLoan(state, this.debtorId) }
    }
}

export const DebtActions1848 = [RepayDebtAction.define((action) => new HydratedRepayDebt(action))]
