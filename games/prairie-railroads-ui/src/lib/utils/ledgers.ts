import type { CardCounts, HydratedPrairieGameState, RailroadId } from '@tabletop/prairie-railroads'
import { boardLayout } from './boardLayout.js'

export type TicketLine = { railroadId: RailroadId; shares: number; amount: number }

export type TicketView = {
    cash: number
    hand: CardCounts
    acting: boolean
    // What each railroad held pays the player next; at the end, what it paid at the payoff.
    lines: TicketLine[]
    next: { label: string; amount: number }
    ifEndedNow: number
    ended: { finalPayoff: number; finalScore: number } | undefined
}

// A player's ticket, as figures only.
export function ticketView(state: HydratedPrairieGameState, playerId: string): TicketView {
    const player = state.getPlayerState(playerId)
    const ended = state.result !== undefined
    const lines = state.holdings(playerId).map((holding) => ({
        railroadId: holding.railroadId,
        shares: holding.shares,
        amount:
            holding.shares *
            (ended
                ? state.finalPayoffPerShare(holding.railroadId)
                : state.nextDividendPerShare(holding.railroadId))
    }))
    return {
        cash: player.cash,
        hand: player.hand,
        acting: !ended && state.activePlayerIds.includes(playerId),
        lines,
        next: {
            label: state.isFinalPayoffNext() ? 'Final payoff next' : 'Next dividend',
            amount: state.nextDividend(playerId)
        },
        ifEndedNow: state.projectedFinalCash(playerId),
        ended: ended
            ? {
                  finalPayoff: lines.reduce((sum, line) => sum + line.amount, 0),
                  finalScore: player.cash
              }
            : undefined
    }
}

export type LedgerView =
    | {
          railroadId: RailroadId
          open: true
          treasury: number
          sharesLeft: number
          // The grid row of its Western Build box, once it has one.
          westernBox: string | undefined
          income: number
          value: number
          dividend: number
          finalPayoff: number
      }
    | { railroadId: RailroadId; open: false }

// A railroad's ledger, as figures only.
export function ledgerView(state: HydratedPrairieGameState, railroadId: RailroadId): LedgerView {
    if (!state.isOpen(railroadId)) {
        return { railroadId, open: false }
    }
    const built = state.westernBuilds.find((entry) => entry.railroadId === railroadId)
    return {
        railroadId,
        open: true,
        treasury: state.railroad(railroadId).treasury,
        sharesLeft: state.unsoldShares(railroadId),
        westernBox: built
            ? boardLayout(state.map).westernBoxes.find((box) => box.id === built.boxId)?.row
            : undefined,
        income: state.income(railroadId),
        value: state.value(railroadId),
        dividend: state.dividendPerShare(railroadId),
        finalPayoff: state.finalPayoffPerShare(railroadId)
    }
}
