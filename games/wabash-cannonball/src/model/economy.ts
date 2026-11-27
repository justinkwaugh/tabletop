import { DECISIONS, DECISION_STEPS_TO_END, Decision } from '../components/rules.js'
import type { RailroadId } from '../components/railroads.js'
import type { DecisionMarkers } from './gameState.js'
import { findRailroad, railroadIncome, sharesSold, type BoardState } from './network.js'

export const DECISIONS_IN_END_FOR_DIVIDENDS = 2

function dividendPerShare(
    board: BoardState,
    railroadId: RailroadId,
    round: (value: number) => number
): number {
    const sold = sharesSold(findRailroad(board, railroadId))
    return sold === 0 ? 0 : round(railroadIncome(board, railroadId) / sold)
}

export function generalDividendPerShare(board: BoardState, railroadId: RailroadId): number {
    return dividendPerShare(board, railroadId, Math.ceil)
}

export function chicagoDividendPerShare(board: BoardState, railroadId: RailroadId): number {
    return dividendPerShare(board, railroadId, Math.floor)
}

export function isInEnd(decisions: DecisionMarkers, decision: Decision): boolean {
    return decisions[decision] === DECISION_STEPS_TO_END[decision]
}

export function availableDecisions(decisions: DecisionMarkers): Decision[] {
    return DECISIONS.filter((decision) => !isInEnd(decisions, decision))
}

export function generalDividendsDue(decisions: DecisionMarkers): boolean {
    const inEnd = DECISIONS.filter((decision) => isInEnd(decisions, decision))
    return inEnd.length >= DECISIONS_IN_END_FOR_DIVIDENDS
}
