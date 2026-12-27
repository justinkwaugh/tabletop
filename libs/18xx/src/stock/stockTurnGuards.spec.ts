import { describe, expect, it } from 'vitest'
import { ActionSource, MachineContext } from '@tabletop/common'
import { AutomaticStockTurnHandler } from './automaticStockTurnHandler.js'
import { HydratedFinishStockTurn } from './finishStockTurn.js'
import { StockRoundHandler } from './stockRoundHandler.js'
import { HydratedStartOperatingSet } from '../operating/startOperatingSet.js'
import {
    TestBystanderId,
    TestCharters,
    TestCompanyId,
    TestPresident,
    TestShareholder,
    finishTurn,
    hydratedRailwayState,
    minimalCompanyRules,
    minimalPlayState,
    pricedStockRules,
    pricedStockState
} from '../testing/index.js'

const handler = new AutomaticStockTurnHandler(
    new StockRoundHandler(pricedStockRules, 'StartingOperatingSet', minimalCompanyRules)
)

function stockTurnOf(playerId: string) {
    const state = hydratedRailwayState({ ...minimalPlayState(), ...pricedStockState() })
    state.activePlayerIds = [playerId]
    state.turnManager.startTurn(playerId, 0)
    return state
}

function contextOf(state: ReturnType<typeof stockTurnOf>) {
    return new MachineContext({ gameConfig: {}, gameState: state })
}

function finish(playerId: string, source = ActionSource.User) {
    return new HydratedFinishStockTurn(
        { ...finishTurn('game', playerId), source },
        pricedStockRules
    )
}

function startOperatingSet() {
    return new HydratedStartOperatingSet(
        { id: 'start', gameId: 'game', source: ActionSource.System, type: 'StartOperatingSet' },
        { charters: TestCharters, roundCount: () => 1, companyOrder: () => [TestCompanyId] }
    )
}

describe('stock turn guards', () => {
    it('refuses a system finish while the player still has another choice', () => {
        const president = contextOf(stockTurnOf(TestPresident.playerId))
        expect(handler.validActionsForPlayer(TestPresident.playerId, president)).toContain(
            'BuyShares'
        )
        expect(
            handler.isValidAction(finish(TestPresident.playerId, ActionSource.System), president)
        ).toBe(false)
        expect(handler.isValidAction(finish(TestPresident.playerId), president)).toBe(true)

        const bystander = contextOf(stockTurnOf(TestBystanderId))
        expect(handler.validActionsForPlayer(TestBystanderId, bystander)).toEqual([
            'FinishStockTurn'
        ])
        expect(handler.isValidAction(finish(TestBystanderId, ActionSource.System), bystander)).toBe(
            true
        )
    })

    it('refuses a finish from a player whose turn it is not', () => {
        const state = stockTurnOf(TestPresident.playerId)
        const outOfTurn = finish(TestShareholder.playerId)
        expect(handler.isValidAction(outOfTurn, contextOf(state))).toBe(false)
        expect(() => outOfTurn.apply(state)).toThrow('Only the acting player can finish the turn')
    })

    it('refuses to start the operating set before the stock round completes', () => {
        const state = stockTurnOf(TestPresident.playerId)
        expect(handler.isValidAction(startOperatingSet(), contextOf(state))).toBe(false)
        state.stockRound.passedPlayerIds = [...state.turnManager.turnOrder]
        state.turnManager.endTurn(0)
        expect(handler.isValidAction(startOperatingSet(), contextOf(state))).toBe(false)
    })
})
