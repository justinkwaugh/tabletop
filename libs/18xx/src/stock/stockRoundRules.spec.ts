import { expect, it } from 'vitest'
import { recordStockAction, type StockRoundRules } from './stockRoundRules.js'
import { TestPresident, pricedStockRules, pricedStockState } from '../testing/index.js'

it.each<[StockRoundRules['passing'], string[]]>([
    ['consecutive', []],
    ['pass-order', ['blair', 'casey']]
])('a stock action under %s passing leaves passed %j', (passing, passed) => {
    const state = pricedStockState()
    state.stockRound.passedPlayerIds = ['blair', TestPresident.playerId, 'casey']
    recordStockAction(state, TestPresident.playerId, { ...pricedStockRules.round, passing })
    expect(state.stockRound.turn.acted).toBe(true)
    expect(state.stockRound.passedPlayerIds).toEqual(passed)
})
