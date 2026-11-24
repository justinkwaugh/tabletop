import {
    MachineState,
    type CardCounts,
    type HydratedPrairieGameState,
    type RailroadId
} from '@tabletop/prairie-railroads'
import { boardLayout } from './boardLayout.js'

// What each railroad held pays the player next; once the final payoff is paid, what it paid
// then; on a called game, nothing, as no payout is coming or was made.
export type TicketLine = { railroadId: RailroadId; shares: number; amount?: number }

// Where the player's money stands: in play, what comes next and what the game's end would bring;
// once the final payoff is paid, that payoff and the final score; on a called game, nothing past
// the cash.
export type TicketOutlook =
    | { kind: 'playing'; next: { label: string; amount: number }; ifEndedNow: number }
    | { kind: 'paid'; finalPayoff: number; finalScore: number }
    | { kind: 'called' }

export type TicketView = {
    cash: number
    hand: CardCounts
    acting: boolean
    lines: TicketLine[]
    outlook: TicketOutlook
}

// The game ended by paying its final payoff, rather than by a call.
function payoffPaid(state: HydratedPrairieGameState): boolean {
    return state.machineState === MachineState.EndOfGame
}

// A player's ticket, as figures only.
export function ticketView(state: HydratedPrairieGameState, playerId: string): TicketView {
    const player = state.getPlayerState(playerId)
    const paid = payoffPaid(state)
    const called = state.result !== undefined && !paid
    const lines = state.holdings(playerId).map((holding) => ({
        railroadId: holding.railroadId,
        shares: holding.shares,
        ...(called
            ? {}
            : {
                  amount:
                      holding.shares *
                      (paid
                          ? state.finalPayoffPerShare(holding.railroadId)
                          : state.nextDividendPerShare(holding.railroadId))
              })
    }))
    const outlook: TicketOutlook = paid
        ? {
              kind: 'paid',
              finalPayoff: lines.reduce((sum, line) => sum + (line.amount ?? 0), 0),
              finalScore: player.cash
          }
        : called
          ? { kind: 'called' }
          : {
                kind: 'playing',
                next: {
                    label: state.isFinalPayoffNext() ? 'Final payoff next' : 'Next dividend',
                    amount: state.nextDividend(playerId)
                },
                ifEndedNow: state.projectedFinalCash(playerId)
            }
    return {
        cash: player.cash,
        hand: player.hand,
        acting: state.result === undefined && state.activePlayerIds.includes(playerId),
        lines,
        outlook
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
          // Per share: the next dividend and the final payoff; none on a called game.
          payouts: { dividend: number; finalPayoff: number } | undefined
      }
    | { railroadId: RailroadId; open: false }

// A railroad's ledger, as figures only.
export function ledgerView(state: HydratedPrairieGameState, railroadId: RailroadId): LedgerView {
    if (!state.isOpen(railroadId)) {
        return { railroadId, open: false }
    }
    const built = state.westernBuilds.find((entry) => entry.railroadId === railroadId)
    const called = state.result !== undefined && !payoffPaid(state)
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
        payouts: called
            ? undefined
            : {
                  dividend: state.dividendPerShare(railroadId),
                  finalPayoff: state.finalPayoffPerShare(railroadId)
              }
    }
}
