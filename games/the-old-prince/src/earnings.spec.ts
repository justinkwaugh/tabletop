import { expect, it } from 'vitest'
import {
    EarningsDistribution,
    createOrdinaryShareCertificates,
    getCompany,
    placeStockMarker,
    type EighteenXXState
} from '@tabletop/18xx'
import { exampleGame } from '@tabletop/18xx/scenarios'
import { TheOldPrinceEarningsRules, TheOldPrinceMarket, peirShares } from './index.js'
import { TheOldPrinceScenarios } from './scenarios/index.js'

function distributing(companyId: string, revenue: number) {
    const { state } = exampleGame(TheOldPrinceScenarios, 'routes')
    state.machineState = 'DistributingEarnings'
    state.routeStep = { companyId, result: { companyId, routes: [], revenue } }
    return state
}

function payments(state: EighteenXXState, companyId: string) {
    const details = new EarningsDistribution(state, TheOldPrinceEarningsRules).evaluate(
        companyId,
        'pay'
    ).details!
    return {
        bankAdjustment: details.bankAdjustment,
        payments: details.payments.map((payment) => [payment.to, payment.amount])
    }
}

it('pays Bank shares to the company, Union Bank shares to Union Bank and reserved shares to nobody', () => {
    const state = distributing('ML', 100)
    expect(payments(state, 'ML')).toEqual({
        bankAdjustment: -10,
        payments: [
            [{ kind: 'player', playerId: 'alex' }, 30],
            [{ kind: 'company', companyId: 'UB' }, 10],
            [{ kind: 'player', playerId: 'blair' }, 20],
            [{ kind: 'company', companyId: 'ML' }, 30]
        ]
    })

    // Four shares held, one in the market, one exchanged out of reserve and two still reserved.
    const alex = { kind: 'player', playerId: 'alex' } as const
    const reserved = { owner: { kind: 'bank' } as const, poolId: 'reserved' }
    state.certificates = [
        ...state.certificates.filter((certificate) => certificate.companyId !== 'So'),
        ...createOrdinaryShareCertificates(
            'So',
            [
                ...Array.from({ length: 5 }, () => ({ owner: alex })),
                { owner: { kind: 'bank' }, poolId: 'market' },
                reserved,
                reserved
            ],
            alex
        )
    ]
    state.routeStep = { companyId: 'So', result: { companyId: 'So', routes: [], revenue: 100 } }
    expect(payments(state, 'So')).toEqual({
        bankAdjustment: -20,
        payments: [
            [alex, 70],
            [{ kind: 'company', companyId: 'So' }, 10]
        ]
    })
})

it('pays PEIR on its surviving shares, rounding each dividend up and retaining half rounded up', () => {
    const state = distributing('PEIR', 101)
    const removed = new Set(
        peirShares(state)
            .slice(0, 2)
            .map((certificate) => certificate.id)
    )
    state.certificates = state.certificates.filter((certificate) => !removed.has(certificate.id))
    const distribution = new EarningsDistribution(state, TheOldPrinceEarningsRules)
    const full = distribution.evaluate('PEIR', 'pay').details!
    expect(full).toMatchObject({ dividendPerShare: 34, bankAdjustment: 1 })
    expect(full.marketMove).toBeUndefined()
    expect(distribution.evaluate('PEIR', 'half-pay').details).toMatchObject({
        retained: 51,
        dividendPerShare: 17,
        bankAdjustment: 1
    })
})

it('adds forty a share only when paying from the $400 ceiling, and never moves an unfloated company', () => {
    const state = distributing('ML', 100)
    const ceiling = TheOldPrinceMarket.spaces.find((space) => space.price === 400)!
    placeStockMarker(state.stockMarket, 'ML', ceiling.id)
    const distribution = new EarningsDistribution(state, TheOldPrinceEarningsRules)
    expect(distribution.evaluate('ML', 'pay').details).toMatchObject({
        bonusPerShare: 40,
        dividendPerShare: 50
    })
    expect(distribution.evaluate('ML', 'withhold').details).toMatchObject({ bonusPerShare: 0 })
    const below = TheOldPrinceMarket.spaces.find((space) => space.moves.right === ceiling.id)!
    placeStockMarker(state.stockMarket, 'ML', below.id)
    expect(distribution.evaluate('ML', 'pay').details).toMatchObject({
        bonusPerShare: 0,
        marketMove: { toMarketSpaceId: ceiling.id }
    })
    getCompany(state, 'ML').floated = false
    expect(distribution.evaluate('ML', 'pay').details!.marketMove).toBeUndefined()
    expect(distribution.evaluate('ML', 'withhold').details!.marketMove).toBeUndefined()
})
