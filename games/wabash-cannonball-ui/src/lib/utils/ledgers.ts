import {
    cubesLeft,
    generalDividendPerShare,
    railroadDefinition,
    railroadIncome,
    sharesSold,
    type HydratedWabashGameState,
    type RailroadId
} from '@tabletop/wabash-cannonball'

export type LedgerView = {
    open: boolean
    treasury: number
    income: number
    dividend: number | undefined
    ownerIds: string[]
    unsold: number
    cubesLeft: number
}

// A railroad's ledger, as figures only: the dividend is what a share pays now, if any is sold.
export function ledgerView(state: HydratedWabashGameState, railroadId: RailroadId): LedgerView {
    const railroad = state.railroad(railroadId)
    const sold = sharesSold(railroad)
    return {
        open: state.isOpen(railroadId),
        treasury: railroad.treasury,
        income: railroadIncome(state, railroadId),
        dividend: sold > 0 ? generalDividendPerShare(state, railroadId) : undefined,
        ownerIds: [...railroad.owners],
        unsold: railroadDefinition(railroadId).shares - sold,
        cubesLeft: cubesLeft(railroad)
    }
}
