import { assertExists, openTurn } from '@tabletop/common'
import type { StockState } from './stockState.js'
import type { StockRoundRules } from './stockRoundRules.js'

export function priorityOrder(state: StockState, rules: StockRoundRules): string[] {
    const order = state.turnManager.turnOrder
    if (state.stockRound.completed) return [...order]
    const passed = state.stockRound.passedPlayerIds
    if (rules.passing === 'pass-order')
        return [...passed, ...order.filter((id) => !passed.includes(id))]
    const first = state.stockRound.turn.acted
        ? (order.indexOf(turnPlayerId(state)) + 1) % order.length
        : order.indexOf(passed[0] ?? turnPlayerId(state))
    return [...order.slice(first), ...order.slice(0, first)]
}

function turnPlayerId(state: StockState): string {
    const turn = openTurn(state.turnManager)
    assertExists(turn, 'Priority follows a turn in progress')
    return turn.playerId
}
