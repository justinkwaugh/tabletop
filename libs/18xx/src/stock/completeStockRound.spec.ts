import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { HydratedCompleteStockRound } from './completeStockRound.js'
import type { StockRoundRules } from './stockRoundRules.js'
import {
    PricedMarket,
    TestPresident,
    hydratedRailwayState,
    minimalPlayState,
    pricedStockState
} from '../testing/index.js'

const soldOutIds = ['R', 'S']
const rules: StockRoundRules = {
    passing: 'consecutive',
    nextPlayerOrder: (state) => [...state.turnManager.turnOrder].reverse(),
    soldOut: (_state, companyId) => soldOutIds.includes(companyId)
}

function completion(source = ActionSource.System) {
    return new HydratedCompleteStockRound(
        { id: 'complete', gameId: 'game', source, type: 'CompleteStockRound' },
        rules,
        PricedMarket,
        { certificateItems: () => [] }
    )
}

function passedRound() {
    const state = hydratedRailwayState({ ...minimalPlayState(), ...pricedStockState() })
    state.turnManager.series = []
    state.stockRound.passedPlayerIds = [...state.turnManager.turnOrder]
    state.companies.push(
        { id: 'S', kind: 'major', started: true },
        { id: 'T', kind: 'major', started: true }
    )
    PricedMarket.placeMarker(state.stockMarket, 'S', '1:0')
    PricedMarket.placeMarker(state.stockMarket, 'T', '2:0')
    return state
}

describe('completing a stock round', () => {
    it('raises sold-out companies in market order, below a marker already at the top', () => {
        const state = passedRound()
        const action = completion()
        action.apply(state)
        expect(action.metadata?.marketMoves).toEqual([
            { companyId: 'R', fromMarketSpaceId: '0:0', toMarketSpaceId: '0:0', steps: 0 },
            { companyId: 'S', fromMarketSpaceId: '1:0', toMarketSpaceId: '0:0', steps: 1 }
        ])
        expect(state.stockMarket.stacks).toEqual([
            { spaceId: '0:0', companyIds: ['R', 'S'] },
            { spaceId: '2:0', companyIds: ['T'] }
        ])
        expect(state.turnManager.turnOrder).toEqual(['casey', 'blair', TestPresident.playerId])
        expect(state.stockRound.completed).toBe(true)
    })

    it('is refused from a player, and before every player has passed', () => {
        expect(() => completion(ActionSource.User).apply(passedRound())).toThrow(
            'Stock round completion requires a system action'
        )
        const unfinished = passedRound()
        unfinished.stockRound.passedPlayerIds.pop()
        expect(() => completion().apply(unfinished)).toThrow(
            'The stock round is not ready to complete'
        )
    })
})
