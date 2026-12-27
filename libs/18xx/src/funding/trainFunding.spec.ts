import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { createRectangularStockMarketSpaces, StockMarketChart } from '../stock/stockMarket.js'
import type { RepeatSales } from '../stock/stockRules.js'
import { EmergencyTrainFunding, type FundingState } from './trainFunding.js'
import {
    TestPresident,
    TestShareholder,
    fundingPolicies,
    fundingPosition,
    fundingTrainRules,
    giveCertificate
} from '../testing/index.js'

function setPresidentCash(state: FundingState, amount: number) {
    const cash = state.cash.find(
        (entry) => entry.owner.kind === 'player' && entry.owner.playerId === TestPresident.playerId
    )
    assertExists(cash, 'The president holds cash')
    cash.amount = amount
}

function startFunding(
    state: FundingState,
    { rules, stocks }: ReturnType<typeof fundingPolicies> = fundingPolicies()
): EmergencyTrainFunding {
    const funding = new EmergencyTrainFunding(state, rules, stocks, fundingTrainRules)
    state.trainFunding = funding.begin(funding.purchases()[0])
    return funding
}

describe('emergency train funding', () => {
    it('is for the cheapest train, a Market train included where the title allows', () => {
        const state = fundingPosition()
        const { rules, stocks } = fundingPolicies()
        const offers = (includeMarketTrains: boolean) =>
            new EmergencyTrainFunding(
                state,
                { ...rules, includeMarketTrains },
                stocks,
                fundingTrainRules
            )
                .purchases()
                .map(({ definitionId, price }) => ({ definitionId, price }))
        expect(offers(true)).toEqual([{ definitionId: '2', price: 100 }])
        expect(offers(false)).toEqual([{ definitionId: '3', price: 180 }])
    })

    it.each<[string, string, number[]]>([
        ['stays out of orange', 'pink', [2]],
        ['falls into orange', 'orange', [1]]
    ])(
        'requires ownership sales beyond the shortfall, judged after a sale that %s',
        (_name, lowerColor, shares) => {
            const state = fundingPosition()
            giveCertificate(state, 'A:share:8', TestPresident)
            const market = new StockMarketChart(
                createRectangularStockMarketSpaces(
                    [
                        [60, 70, 80],
                        [50, 60, 70]
                    ],
                    (row) => (row ? lowerColor : 'pink')
                )
            )
            const next = startFunding(state, fundingPolicies({ market })).next()
            if (next.kind !== 'sell') throw new Error('Expected a required sale')
            expect(next.owner).toEqual(TestPresident)
            expect(next.sales.map((sale) => sale.sales[0].shares)).toEqual(shares)
        }
    )

    it('declares bankruptcy for the price less what the president could contribute', () => {
        const state = fundingPosition()
        setPresidentCash(state, 9)
        const policies = fundingPolicies()
        const funding = new EmergencyTrainFunding(
            state,
            { ...policies.rules, saleTerms: () => 'Not for sale' },
            policies.stocks,
            fundingTrainRules
        )
        const preview = funding.preview(funding.purchases()[0])
        expect(preview.contributions).toEqual([{ owner: TestPresident, amount: 9 }])
        expect(preview.choice).toEqual({ kind: 'bankrupt', shortfall: 91 })
    })

    it.each<[RepeatSales | undefined, string]>([
        [undefined, 'contribute'],
        ['separate', 'sell'],
        ['extend-block', 'sell']
    ])(
        'after one sale of a company, with %s repeat sales, next asks to %s',
        (repeatSales, kind) => {
            const state = fundingPosition()
            giveCertificate(state, 'A:share:1', TestShareholder)
            setPresidentCash(state, 0)
            const funding = startFunding(state, fundingPolicies({ repeatSales }))
            const first = funding.next()
            if (first.kind !== 'sell') throw new Error('Expected the president to sell')
            funding.applySale(first.sales[0])
            expect(funding.next().kind).toBe(kind)
        }
    )
})
