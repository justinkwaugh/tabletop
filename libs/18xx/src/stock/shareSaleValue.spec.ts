import { expect, it } from 'vitest'
import { createStockRound } from './stockRound.js'
import {
    createRectangularStockMarketSpaces,
    placeStockMarker,
    StockMarketChart
} from './stockMarket.js'
import { evaluateShareSale, evaluateShareDisposal, applyShareSale } from './shareSale.js'
import { shareSaleValue } from './shareSaleValue.js'
import { priorityOrder } from './priorityOrder.js'
import type { StockRules } from './stockRules.js'
import {
    PricedMarket,
    TestPresident as seller,
    TestShareholder as other,
    pricedStockRules as rules,
    pricedStockState
} from '../testing/index.js'

const bank = { kind: 'bank' } as const
it('limits liquidation by market capacity and presidency without mutating state', () => {
    const state = pricedStockState()
    const before = structuredClone(state)
    expect(shareSaleValue(state, seller, rules)).toBe(400)
    expect(state).toEqual(before)
    expect(shareSaleValue(state, seller, { ...rules, presidencyCandidates: () => [seller] })).toBe(
        300
    )
    expect(
        shareSaleValue(state, seller, {
            ...rules,
            saleTerms: () => ({
                payer: bank,
                price: 100,
                destinationPoolId: 'market',
                marketLimit: 50,
                maximumShares: 2,
                direction: 'down',
                movement: 1
            })
        })
    ).toBe(200)
    expect(shareSaleValue(state, seller, { ...rules, saleTerms: () => 'Not until operated' })).toBe(
        0
    )
})

function stockTurnOf(playerId: string) {
    const state = pricedStockState()
    state.activePlayerIds = [playerId]
    state.turnManager.series = [
        { type: 'turn', playerId: 'blair', start: 0, end: 1 },
        { type: 'turn', playerId, start: 1 }
    ]
    return state
}

it('keeps priority through passes and advances it after a stock action', () => {
    const state = stockTurnOf('casey')
    state.stockRound.passedPlayerIds = ['blair']
    expect(priorityOrder(state, rules.round)).toEqual(['blair', 'casey', 'alex'])
    state.stockRound.turn.acted = true
    expect(priorityOrder(state, rules.round)).toEqual(['alex', 'blair', 'casey'])
    state.stockRound.completed = true
    state.turnManager.turnOrder = ['casey', 'alex', 'blair']
    expect(priorityOrder(state, rules.round)).toEqual(['casey', 'alex', 'blair'])
})

it('keeps the priority of the turn in progress once a called game has no active player', () => {
    const state = stockTurnOf('casey')
    state.activePlayerIds = []
    expect(priorityOrder(state, rules.round)).toEqual(['casey', 'alex', 'blair'])
    state.stockRound.turn.acted = true
    expect(priorityOrder(state, rules.round)).toEqual(['alex', 'blair', 'casey'])
})

it('keeps the priority of a called game whose players have all passed', () => {
    const state = pricedStockState()
    state.activePlayerIds = []
    state.turnManager.series = [{ type: 'turn', playerId: 'alex', start: 0, end: 1 }]
    state.stockRound.passedPlayerIds = ['blair', 'casey', 'alex']
    expect(priorityOrder(state, rules.round)).toEqual(['blair', 'casey', 'alex'])
})

it('keeps the priority of the turn in progress while another player answers an offer', () => {
    const state = stockTurnOf('casey')
    state.activePlayerIds = ['blair']
    expect(priorityOrder(state, rules.round)).toEqual(['casey', 'alex', 'blair'])
})

it('uses pass order for titles that award priority by passing', () => {
    const state = pricedStockState()
    state.stockRound.passedPlayerIds = ['casey', 'alex']
    expect(priorityOrder(state, { ...rules.round, passing: 'pass-order' })).toEqual([
        'casey',
        'alex',
        'blair'
    ])
    state.stockRound.passedPlayerIds = ['alex']
    expect(priorityOrder(state, { ...rules.round, passing: 'pass-order' })).toEqual([
        'alex',
        'blair',
        'casey'
    ])
})

it('requires a separate stock action for each company sale', () => {
    const state = pricedStockState()
    const before = structuredClone(state)
    expect(
        evaluateShareSale(
            state,
            {
                playerId: 'alex',
                seller,
                sales: [
                    { companyId: 'R', shares: 1 },
                    { companyId: 'S', shares: 1 }
                ]
            },
            rules
        ).reason
    ).toBe('Sell one company per action.')
    expect(
        evaluateShareSale(
            state,
            { playerId: 'alex', seller, sales: [{ companyId: 'R', shares: 2 }] },
            rules
        ).details?.proceeds
    ).toBe(200)
    expect(state).toEqual(before)
})

it.each([false, true])(
    'extends a sale block at its original price with cumulative movement (per share: %s)',
    (perShare) => {
        const state = pricedStockState()
        const extended: StockRules = {
            ...rules,
            repeatSales: 'extend-block',
            saleTerms: (current, companyId, shares) => ({
                payer: bank,
                price: PricedMarket.companySpace(current.stockMarket, companyId).price,
                destinationPoolId: 'market',
                marketLimit: 80,
                maximumShares: 3,
                direction: 'down',
                movement: perShare ? shares : 1
            })
        }
        const first = evaluateShareSale(
            state,
            { playerId: 'alex', seller, sales: [{ companyId: 'R', shares: 1 }] },
            extended
        )
        expect(first.details?.proceeds).toBe(100)
        if (!first.details) throw new Error('Expected legal first sale')
        applyShareSale(state, first.details)
        state.stockRound.turn.companiesSold = ['R']
        state.stockRound.turn.saleBlocks = [
            {
                id: 'first',
                companyId: 'R',
                seller,
                price: 100,
                shares: 1,
                movement: 1,
                direction: 'down'
            }
        ]
        const next = evaluateShareSale(
            state,
            { playerId: 'alex', seller, sales: [{ companyId: 'R', shares: 2 }] },
            extended
        )
        expect(next.details?.proceeds).toBe(200)
        expect(next.details?.sales[0].price).toBe(100)
        expect(next.details?.sales[0].toMarketSpaceId).toBe(perShare ? '3:0' : '1:0')
        expect(
            evaluateShareSale(
                state,
                { playerId: 'alex', seller, sales: [{ companyId: 'R', shares: 3 }] },
                extended
            ).reason
        ).toContain('per-turn')
        expect(
            evaluateShareSale(
                state,
                { playerId: 'alex', seller, sales: [{ companyId: 'R', shares: 1 }] },
                rules
            ).reason
        ).toContain('one block')
        state.stockRound.turn = createStockRound(3).turn
        expect(
            evaluateShareSale(
                state,
                { playerId: 'alex', seller, sales: [{ companyId: 'R', shares: 1 }] },
                extended
            ).details?.proceeds
        ).toBe(90)
    }
)

it('uses the actual asset owner for directional sales, independently of the active player', () => {
    const state = pricedStockState()
    const row = new StockMarketChart(
        createRectangularStockMarketSpaces([[80, 90, 100]], () => 'white')
    )
    state.stockMarket = { stacks: [] }
    row.placeMarker(state.stockMarket, 'R', '0:2')
    const directional: StockRules = {
        ...rules,
        market: row,
        saleTerms(current, companyId, shares, owner) {
            const president = current.companies.find(
                (company) => company.id === companyId
            )?.president
            return {
                payer: bank,
                price: 100,
                destinationPoolId: 'market',
                marketLimit: 50,
                maximumShares: 10,
                direction: 'left',
                movement:
                    owner.kind === president?.kind &&
                    owner.kind === 'player' &&
                    president.kind === 'player' &&
                    owner.playerId === president.playerId
                        ? shares
                        : 0
            }
        }
    }
    expect(
        evaluateShareDisposal(state, other, [{ companyId: 'R', shares: 1 }], directional).details
            ?.sales[0].toMarketSpaceId
    ).toBe('0:2')
    expect(
        evaluateShareDisposal(state, seller, [{ companyId: 'R', shares: 1 }], directional).details
            ?.sales[0].toMarketSpaceId
    ).toBe('0:1')
    state.stockRound.turn.saleBlocks = [
        {
            id: 'first',
            companyId: 'R',
            seller,
            price: 100,
            shares: 1,
            movement: 1,
            direction: 'left'
        }
    ]
    state.stockRound.turn.companiesSold = ['R']
    placeStockMarker(state.stockMarket, 'R', '0:1')
    const extended = evaluateShareSale(
        state,
        {
            playerId: 'alex',
            seller,
            sales: [{ companyId: 'R', shares: 1 }]
        },
        { ...directional, repeatSales: 'extend-block' }
    )
    expect(extended.details?.sales[0].toMarketSpaceId).toBe('0:0')
})

it('leaves the marker in place for a held sale, so the next sale fetches the same price', () => {
    const state = pricedStockState()
    const held: StockRules = {
        ...rules,
        saleTerms: (current, companyId) => ({
            payer: bank,
            price: PricedMarket.companySpace(current.stockMarket, companyId).price,
            destinationPoolId: 'market',
            marketLimit: 80,
            maximumShares: 3,
            direction: 'down',
            movement: 1
        }),
        holdsMarketMove: (_current, _sale, owner) => owner.kind === 'player'
    }
    const first = evaluateShareDisposal(state, seller, [{ companyId: 'R', shares: 1 }], held)
    if (!first.details) throw new Error('Expected a legal sale')
    expect(first.details.sales[0]).toMatchObject({
        fromMarketSpaceId: '0:0',
        toMarketSpaceId: '0:0'
    })
    applyShareSale(state, first.details)
    expect(PricedMarket.companySpace(state.stockMarket, 'R').id).toBe('0:0')
    expect(
        state.certificates.filter((certificate) => certificate.poolId === 'market')
    ).toHaveLength(2)
    const second = evaluateShareDisposal(state, seller, [{ companyId: 'R', shares: 1 }], held)
    expect(second.details?.proceeds).toBe(100)
})
