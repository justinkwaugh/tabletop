import { expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import {
    evaluateSharePurchase,
    evaluateShareSale,
    getCompany,
    sameOwner,
    type EighteenXXState,
    type Owner,
    type SellShares,
    type ShareSale
} from '@tabletop/18xx'
import { exampleGame, purchase } from '@tabletop/18xx/scenarios'
import { TheOldPrinceStockRules } from './stockRules.js'
import { TheOldPrinceOperatingRules } from './roundRules.js'
import { TheOldPrinceScenarios } from './scenarios/index.js'

const alex = { kind: 'player', playerId: 'alex' } as const
const blair = { kind: 'player', playerId: 'blair' } as const
const casey = { kind: 'player', playerId: 'casey' } as const
const union = { kind: 'company', companyId: 'UB' } as const

function trading() {
    return exampleGame(TheOldPrinceScenarios, 'trading').state
}
function give(state: EighteenXXState, certificateId: string, owner: Owner) {
    const certificate = state.certificates.find((certificate) => certificate.id === certificateId)
    if (!certificate) throw new Error(`Missing certificate ${certificateId}`)
    certificate.owner = owner
    delete certificate.poolId
}
function sell(sales: ShareSale[], seller: Owner = alex): SellShares {
    return {
        id: 'sell',
        gameId: 'purchase-example',
        type: 'SellShares',
        source: ActionSource.User,
        playerId: 'alex',
        seller,
        sales,
        expectedProceeds: 1
    }
}

it('pays a treasury share’s price to the company', () => {
    const state = trading()
    expect(
        evaluateSharePurchase(state, purchase('ML:share:7', 92), TheOldPrinceStockRules).details
            ?.payments
    ).toEqual([{ from: alex, to: { kind: 'company', companyId: 'ML' }, amount: 92 }])
})

it('pays a Union Bank purchase from Union Bank first, then its owner', () => {
    const state = trading()
    expect(
        evaluateSharePurchase(state, purchase('ML:share:5', 92, union), TheOldPrinceStockRules)
            .details?.payments
    ).toEqual([
        { from: union, to: { kind: 'bank' }, amount: 40 },
        { from: alex, to: { kind: 'bank' }, amount: 52 }
    ])
    state.cash.find((cash) => sameOwner(cash.owner, alex))!.amount = 51
    expect(
        evaluateSharePurchase(state, purchase('ML:share:5', 92, union), TheOldPrinceStockRules)
            .reason
    ).toContain('cannot afford')
})

it('rejects reserved shares and lets Union Bank buy once a round', () => {
    const state = trading()
    expect(
        evaluateSharePurchase(state, purchase('ML:share:8', 92), TheOldPrinceStockRules).reason
    ).toContain('not available')
    expect(TheOldPrinceStockRules.buyers(state, 'alex')).toEqual([alex, union])
    state.stockRound.companyPurchases.push('UB')
    expect(TheOldPrinceStockRules.buyers(state, 'alex')).toEqual([alex])
    expect(
        evaluateSharePurchase(state, purchase('ML:share:5', 92, union), TheOldPrinceStockRules)
            .reason
    ).toContain('cannot buy')
    expect(
        evaluateSharePurchase(state, purchase('ML:share:5', 92), TheOldPrinceStockRules).details
    ).toBeDefined()
})

it('counts reserved and Union Bank shares as sold, but not Bank or treasury shares', () => {
    const state = trading()
    const soldOut = () => TheOldPrinceStockRules.round.soldOut(state, 'ML')
    expect(soldOut()).toBe(false)
    give(state, 'ML:share:5', casey)
    give(state, 'ML:share:6', casey)
    expect(soldOut()).toBe(false)
    give(state, 'ML:share:7', casey)
    expect(soldOut()).toBe(true)
})

it('operates by phase, with PEIR last until it closes and never Union Bank', () => {
    const { state } = exampleGame(TheOldPrinceScenarios, 'starting')
    state.phaseId = '4+'
    expect(TheOldPrinceOperatingRules.roundCount(state)).toBe(3)
    state.phaseId = '2H'
    expect(TheOldPrinceOperatingRules.roundCount(state)).toBe(1)
    expect(TheOldPrinceOperatingRules.companyOrder(state).at(-1)).toBe('PEIR')
    expect(TheOldPrinceOperatingRules.companyOrder(state)).not.toContain('UB')
    getCompany(state, 'PEIR').closed = true
    expect(TheOldPrinceOperatingRules.companyOrder(state)).not.toContain('PEIR')
})

it('hands a presidency to Union Bank only after players', () => {
    const purchased = trading()
    give(purchased, 'ML:share:3', union)
    give(purchased, 'ML:share:4', union)
    expect(
        evaluateSharePurchase(purchased, purchase('ML:share:5', 92, union), TheOldPrinceStockRules)
            .details?.presidency?.next
    ).toEqual(union)

    const tied = trading()
    give(tied, 'ML:share:6', union)
    expect(
        evaluateShareSale(tied, sell([{ companyId: 'ML', shares: 2 }]), TheOldPrinceStockRules)
            .details?.sales[0].presidency?.next
    ).toEqual(blair)

    const ahead = trading()
    give(ahead, 'ML:share:3', union)
    give(ahead, 'ML:share:4', casey)
    expect(
        evaluateShareSale(ahead, sell([{ companyId: 'ML', shares: 2 }]), TheOldPrinceStockRules)
            .details?.sales[0].presidency?.next
    ).toEqual(union)
})

it('rejects Union Bank sales, PEIR sales, oversized blocks and unoperated companies', () => {
    const state = trading()
    const evaluate = (companyId: string, shares: number, seller: Owner = alex) =>
        evaluateShareSale(state, sell([{ companyId, shares }], seller), TheOldPrinceStockRules)
            .reason
    expect(evaluate('ML', 1, union)).toContain('cannot sell')
    expect(evaluate('PEIR', 1)).toContain('no saleable')
    give(state, 'ML:share:5', alex)
    expect(evaluate('ML', 4)).toContain('sale limit')
    getCompany(state, 'ML').operated = false
    expect(evaluate('ML', 1)).toContain('operated')
})
