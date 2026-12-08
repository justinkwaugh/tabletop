import {
    RAILROAD_IDS,
    generalDividendPerShare,
    sharesHeld,
    type HydratedWabashGameState,
    type RailroadId
} from '@tabletop/wabash-cannonball'

export type TicketLine = { railroadId: RailroadId; shares: number; amount: number }

export type TicketView = {
    cash: number
    lines: TicketLine[]
    // What the player's shares pay at the next General Dividends; none with no share or at the end.
    nextDividend: number | undefined
    acting: boolean
    final: boolean
}

// A player's ticket, as figures only: cash, each railroad held with what its shares pay now.
export function ticketView(state: HydratedWabashGameState, playerId: string): TicketView {
    const final = state.result !== undefined
    const lines = RAILROAD_IDS.flatMap((railroadId) => {
        const shares = sharesHeld(state.railroad(railroadId), playerId)
        if (shares === 0) {
            return []
        }
        return [{ railroadId, shares, amount: shares * generalDividendPerShare(state, railroadId) }]
    })
    return {
        cash: state.getPlayerState(playerId).cash,
        lines,
        nextDividend:
            final || lines.length === 0
                ? undefined
                : lines.reduce((total, line) => total + line.amount, 0),
        acting: state.activePlayerIds.includes(playerId),
        final
    }
}
