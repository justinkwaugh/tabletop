import { assertExists } from '@tabletop/common'
import type { StockState } from './stockState.js'
import type { StockRoundRules } from './stockRoundRules.js'

export function priorityOrder(state: StockState, rules: StockRoundRules): string[] {
    const order = state.turnManager.turnOrder
    if (state.stockRound.completed) return [...order]
    const passed = state.stockRound.passedPlayerIds
    if (rules.passing === 'pass-order')
        return [...passed, ...order.filter((id) => !passed.includes(id))]
    const turnPlayerId = state.activePlayerIds[0] ?? interruptedTurnPlayerId(state)
    assertExists(turnPlayerId, 'An unfinished stock round requires a turn in progress')
    const first = state.stockRound.turn.acted
        ? (order.indexOf(turnPlayerId) + 1) % order.length
        : order.indexOf(passed[0] ?? turnPlayerId)
    return [...order.slice(first), ...order.slice(0, first)]
}

/** A called game has no active player, and its last turn stays open. */
function interruptedTurnPlayerId(state: StockState): string | undefined {
    return state.turnManager.series.findLast((turn) => !turn.end)?.playerId
}
