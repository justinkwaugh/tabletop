import { ActionSource, assert, assertExists, type HydratedGameState } from '@tabletop/common'
import { systemEvent } from '../actions/titleAction.js'
import { createStockRound } from './stockRound.js'
import type { StockRoundRules } from './stockRoundRules.js'
import type { StockState } from './stockState.js'

const RepeatStockRoundAction = systemEvent('RepeatStockRound', {})
/**
 * Another stock round straight after one that ended, where the title's rules say nothing could
 * operate: 1880 Romania's when no company has started (owner decision).
 */
export const RepeatStockRound = RepeatStockRoundAction.schema
export const isRepeatStockRound = RepeatStockRoundAction.is

/** Whether the stock round that just ended is followed at once by another. */
export function stockRoundRepeats(
    state: StockState,
    rules: Pick<StockRoundRules, 'repeats'>
): boolean {
    return state.stockRound.completed && !!rules.repeats?.(state)
}

export class HydratedRepeatStockRound extends RepeatStockRoundAction.Base {
    readonly #rules: Pick<StockRoundRules, 'repeats'>
    constructor(
        data: ConstructorParameters<typeof RepeatStockRoundAction.Base>[0],
        rules: Pick<StockRoundRules, 'repeats'>
    ) {
        super(data)
        this.#rules = rules
    }
    apply(state: HydratedGameState & StockState): void {
        assert(
            this.source === ActionSource.System && stockRoundRepeats(state, this.#rules),
            'A stock round repeats only as its rules say'
        )
        state.stockRound = createStockRound(state.stockRound.number + 1)
        const [playerId] = state.turnManager.turnOrder
        assertExists(playerId, 'Stock round requires a priority player')
        state.activePlayerIds = [playerId]
        state.turnManager.startTurn(playerId, state.actionCount + 1)
    }
}

export function repeatStockRoundActions(rules: Pick<StockRoundRules, 'repeats'>) {
    return rules.repeats
        ? [RepeatStockRoundAction.define((action) => new HydratedRepeatStockRound(action, rules))]
        : []
}
