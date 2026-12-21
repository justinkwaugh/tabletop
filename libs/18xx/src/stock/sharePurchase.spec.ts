import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { sameOwner } from '../finance/finance.js'
import { evaluateSharePurchase, type PurchaseRequest } from './sharePurchase.js'
import type { StockState } from './stockState.js'
import type { StockRules } from './stockRules.js'
import {
    TestPresident,
    TestShareholder,
    giveCertificate,
    pricedStockRules,
    pricedStockState
} from '../testing/index.js'

const ipoShare: PurchaseRequest = {
    playerId: TestPresident.playerId,
    buyer: TestPresident,
    certificateId: 'R:share:7'
}

describe('a share purchase', () => {
    it('is settled at the terms’ price despite another owner’s sale of the company', () => {
        const state = pricedStockState()
        state.stockRound.sales.push({ owner: TestShareholder, companyId: 'R' })
        expect(evaluateSharePurchase(state, ipoShare, pricedStockRules).details).toMatchObject({
            price: 100,
            payments: [{ from: TestPresident, amount: 100 }]
        })
    })

    it.each<{
        name: string
        reason: string
        change?: (state: StockState) => void
        rules?: Partial<StockRules>
        request?: Partial<PurchaseRequest>
    }>([
        {
            name: 'the buyer lacks the cash',
            reason: 'The buyer cannot afford this purchase.',
            change: (state) => {
                const cash = state.cash.find((entry) => sameOwner(entry.owner, TestPresident))
                assertExists(cash, 'The president holds cash')
                cash.amount = 99
            }
        },
        {
            name: 'the buyer sold the company earlier this round',
            reason: 'The buyer sold shares in this company this stock round.',
            change: (state) => state.stockRound.sales.push({ owner: TestPresident, companyId: 'R' })
        },
        {
            name: 'it passes the certificate limit',
            reason: 'The purchase exceeds the certificate limit.',
            rules: { certificateLimit: () => 4 }
        },
        {
            name: 'it passes the ownership limit',
            reason: 'The purchase exceeds the ownership limit.',
            rules: { ownershipLimit: () => 50 }
        },
        {
            name: 'the player buys for an owner they do not act for',
            reason: 'This player cannot buy for that owner.',
            request: { buyer: TestShareholder }
        }
    ])('is refused when $name', ({ reason, change, rules, request }) => {
        const state = pricedStockState()
        change?.(state)
        expect(
            evaluateSharePurchase(
                state,
                { ...ipoShare, ...request },
                { ...pricedStockRules, ...rules }
            ).reason
        ).toBe(reason)
    })

    it('cannot pass the certificate limit through the presidency exchange it causes', () => {
        const state = pricedStockState()
        for (const id of ['R:share:1', 'R:share:2', 'R:share:3'])
            giveCertificate(state, id, { kind: 'bank' }, 'market')
        state.activePlayerIds = [TestShareholder.playerId]
        const request: PurchaseRequest = {
            playerId: TestShareholder.playerId,
            buyer: TestShareholder,
            certificateId: 'R:share:7'
        }
        expect(
            evaluateSharePurchase(state, request, {
                ...pricedStockRules,
                certificateLimit: () => 3
            }).details?.presidency?.next
        ).toEqual(TestShareholder)
        expect(
            evaluateSharePurchase(state, request, {
                ...pricedStockRules,
                certificateLimit: () => 2
            }).reason
        ).toBe('The purchase exceeds the certificate limit.')
    })
})
