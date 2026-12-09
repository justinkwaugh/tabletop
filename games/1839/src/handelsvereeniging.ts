import {
    CashPayment,
    chargePlayers,
    currentDebt,
    privateOwner,
    systemEvent,
    type ActionDefinition
} from '@tabletop/18xx'
import { ActionSource, assert } from '@tabletop/common'
import * as Type from 'typebox'
import { HandelsvereenigingId } from './ids.js'
import { hasHandelsvereeniging } from './opening.js'
import type { HydratedState1839 } from './state.js'

const Id = Type.String({ minLength: 1 })
/** What its owner pays the bank as each operating round starts (§8.1). */
export const HandelsvereenigingCharge = 100

/** The player who owes the charge for the round under way. */
export function chargeDue(state: HydratedState1839): string | undefined {
    const set = state.operatingSet
    if (!set || set.completed || !set.privateIncomePaid || !hasHandelsvereeniging(state))
        return undefined
    const owner = privateOwner(state, HandelsvereenigingId)
    if (owner?.kind !== 'player') return undefined
    const charged = state.chargedRound
    const paid = charged?.set === set.number && charged.round === set.roundNumber
    // The charge falls due as the round starts, before any company operates.
    return !paid && set.completedCompanyIds.length === 0 ? owner.playerId : undefined
}

const ChargeAction = systemEvent('ChargeHandelsvereeniging', {
    metadata: Type.Optional(
        Type.Object(
            {
                ownerId: Id,
                payments: Type.Array(CashPayment),
                owed: Type.Optional(Type.Integer({ minimum: 1 }))
            },
            { additionalProperties: false }
        )
    )
})
export const ChargeHandelsvereeniging = ChargeAction.schema
export type ChargeHandelsvereeniging = Type.Static<typeof ChargeHandelsvereeniging>
export const isChargeHandelsvereeniging = ChargeAction.is

export class HydratedChargeHandelsvereeniging
    extends ChargeAction.Base
    implements ChargeHandelsvereeniging
{
    declare type: 'ChargeHandelsvereeniging'
    declare metadata?: ChargeHandelsvereeniging['metadata']
    apply(state: HydratedState1839): void {
        const ownerId = chargeDue(state)
        const set = state.operatingSet
        assert(
            this.source === ActionSource.System && ownerId && set,
            'The Handelsvereeniging’s owner pays as an operating round starts'
        )
        state.chargedRound = { set: set.number, round: set.roundNumber }
        const payments = chargePlayers(
            state,
            [{ playerId: ownerId, amount: HandelsvereenigingCharge }],
            'OperatingSet'
        )
        const owed = currentDebt(state)?.amount
        this.metadata = { ownerId, payments, ...(owed ? { owed } : {}) }
    }
}

export const HandelsvereenigingActions1839: ActionDefinition[] = [
    ChargeAction.define((action) => new HydratedChargeHandelsvereeniging(action))
]
