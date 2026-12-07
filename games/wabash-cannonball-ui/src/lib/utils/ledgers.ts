import {
    cubesLeft,
    generalDividendPerShare,
    railroadDefinition,
    railroadIncome,
    sharesHeld,
    sharesSold,
    type HydratedWabashGameState,
    type RailroadId
} from '@tabletop/wabash-cannonball'

export type LedgerView = {
    open: boolean
    treasury: number
    income: number
    dividend: number | undefined
    unsold: number
    cubesLeft: number
    holders: Holder[]
}

// A player holding shares of a railroad, and how many.
export type Holder = { playerId: string; shares: number }

// Who holds a railroad's shares and how many, in seat order.
function holdersOf(state: HydratedWabashGameState, railroadId: RailroadId): Holder[] {
    const railroad = state.railroad(railroadId)
    return state.seatOrder.flatMap((playerId) => {
        const shares = sharesHeld(railroad, playerId)
        return shares > 0 ? [{ playerId, shares }] : []
    })
}

// A railroad's ledger, as figures and holders: the dividend is what a share pays now, if any is
// sold.
export function ledgerView(state: HydratedWabashGameState, railroadId: RailroadId): LedgerView {
    const railroad = state.railroad(railroadId)
    const sold = sharesSold(railroad)
    return {
        open: state.isOpen(railroadId),
        treasury: railroad.treasury,
        income: railroadIncome(state, railroadId),
        dividend: sold > 0 ? generalDividendPerShare(state, railroadId) : undefined,
        unsold: railroadDefinition(railroadId).shares - sold,
        cubesLeft: cubesLeft(railroad),
        holders: holdersOf(state, railroadId)
    }
}
