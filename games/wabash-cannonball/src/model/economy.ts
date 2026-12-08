import { DECISIONS, DECISION_STEPS_TO_END, Decision } from '../components/rules.js'
import type { RailroadId } from '../components/railroads.js'
import type { DecisionMarkers, WabashGameState } from './gameState.js'
import { findRailroad, railroadIncome, sharesSold, type BoardState } from './network.js'

export const DECISIONS_IN_END_FOR_DIVIDENDS = 2

// How many General Dividends have been paid: one ends each dividend cycle.
export function dividendsPaid(state: Pick<WabashGameState, 'cycles'>): number {
    return state.cycles.series.filter((cycle) => cycle.end !== undefined).length
}

function dividendPerShare(
    board: BoardState,
    railroadId: RailroadId,
    round: (value: number) => number
): number {
    const sold = sharesSold(findRailroad(board, railroadId))
    return sold === 0 ? 0 : round(railroadIncome(board, railroadId) / sold)
}

// General Dividends: income divided by shares sold, rounded up.
export function generalDividendPerShare(board: BoardState, railroadId: RailroadId): number {
    return dividendPerShare(board, railroadId, Math.ceil)
}

// Chicago Dividend: income divided by shares sold, rounded down.
export function chicagoDividendPerShare(board: BoardState, railroadId: RailroadId): number {
    return dividendPerShare(board, railroadId, Math.floor)
}

// Decisions: a marker in End has taken all its steps.
export function isInEnd(decisions: DecisionMarkers, decision: Decision): boolean {
    return decisions[decision] === DECISION_STEPS_TO_END[decision]
}

// Decisions: a Decision whose marker is in End cannot be taken.
export function availableDecisions(decisions: DecisionMarkers): Decision[] {
    return DECISIONS.filter((decision) => !isInEnd(decisions, decision))
}

// General Dividends: due once two Decision markers are in End.
export function generalDividendsDue(decisions: DecisionMarkers): boolean {
    const inEnd = DECISIONS.filter((decision) => isInEnd(decisions, decision))
    return inEnd.length >= DECISIONS_IN_END_FOR_DIVIDENDS
}
