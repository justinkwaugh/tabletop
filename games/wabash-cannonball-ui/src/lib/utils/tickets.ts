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
    // Which General Dividends the lines' amounts are: the next while play goes on, the last once
    // they have ended the game, and none in a game called before they were paid.
    dividends: 'next' | 'last' | undefined
    // The lines' amounts together. With no share there is none to come, but the last paid $0; none
    // too with no General Dividends to show.
    total: number | undefined
    acting: boolean
    final: boolean
}

// General Dividends end the dividend cycle they are paid in, and only the last leave no new one
// begun; nothing changes after them, so the finished state still pays what they paid. A game called
// during a cycle had none paid for it.
function dividendsShown(state: HydratedWabashGameState): TicketView['dividends'] {
    if (state.result === undefined) {
        return 'next'
    }
    return state.cycles.series.at(-1)?.end === undefined ? undefined : 'last'
}

// A player's ticket, as figures only: cash, each railroad held with what its shares pay at the next
// General Dividends, or paid at the last.
export function ticketView(state: HydratedWabashGameState, playerId: string): TicketView {
    const dividends = dividendsShown(state)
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
        dividends,
        total:
            dividends === undefined || (dividends === 'next' && lines.length === 0)
                ? undefined
                : lines.reduce((total, line) => total + line.amount, 0),
        acting: state.activePlayerIds.includes(playerId),
        final: state.result !== undefined
    }
}
