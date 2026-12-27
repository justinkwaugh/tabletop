import { describe, expect, it } from 'vitest'
import { evaluateShareDisposal, evaluateShareSale, mustSellShares } from './shareSale.js'
import { evaluateSharePurchase } from './sharePurchase.js'
import { exceedsStockLimits, type StockRules, type StockTurnOrder } from './stockRules.js'
import {
    TestBystanderId,
    TestPresident,
    giveCertificate,
    pricedStockRules,
    pricedStockState
} from '../testing/index.js'

function saleOf(shares: number) {
    return {
        playerId: TestPresident.playerId,
        seller: TestPresident,
        sales: [{ companyId: 'R', shares }]
    }
}

describe('a share sale', () => {
    it.each<[StockTurnOrder, boolean, boolean]>([
        ['sell-buy', false, false],
        ['sell-buy-or-buy-sell', false, true],
        ['sell-buy-or-buy-sell', true, false],
        ['sell-buy-sell', true, true]
    ])(
        'after the turn’s purchase, in %s order with sales before it %s, is allowed: %s',
        (turnOrder, soldBeforeBuying, allowed) => {
            const state = pricedStockState()
            state.stockRound.turn.bought = true
            state.stockRound.turn.soldBeforeBuying = soldBeforeBuying
            const result = evaluateShareSale(state, saleOf(1), { ...pricedStockRules, turnOrder })
            expect(result.reason).toBe(
                allowed ? undefined : 'Selling is not allowed after this purchase.'
            )
        }
    )

    it.each<[string, () => ReturnType<typeof evaluateShareSale>, string]>([
        [
            'leaves a president below the president’s certificate with no successor',
            () =>
                evaluateShareSale(pricedStockState(), saleOf(4), {
                    ...pricedStockRules,
                    presidencyCandidates: () => [TestPresident]
                }),
            'No eligible owner can take the presidency.'
        ],
        [
            'names a company twice',
            () =>
                evaluateShareDisposal(
                    pricedStockState(),
                    TestPresident,
                    [
                        { companyId: 'R', shares: 1 },
                        { companyId: 'R', shares: 1 }
                    ],
                    pricedStockRules
                ),
            'Choose one sale block for each company.'
        ],
        [
            'sells no shares',
            () => evaluateShareSale(pricedStockState(), saleOf(0), pricedStockRules),
            'Choose a positive number of shares.'
        ],
        [
            'sells a negative number of shares',
            () => evaluateShareSale(pricedStockState(), saleOf(-1), pricedStockRules),
            'Choose a positive number of shares.'
        ]
    ])('is refused when it %s', (_name, evaluate, reason) => {
        expect(evaluate().reason).toBe(reason)
    })
})

describe('stock limits', () => {
    it('oblige a sale only while one is legal, and still allow a purchase that adds no certificate', () => {
        const state = pricedStockState()
        for (const id of ['R:share:4', 'R:share:5', 'R:share:7', 'R:share:8'])
            giveCertificate(state, id, { kind: 'bank' }, 'market')
        const rules: StockRules = {
            ...pricedStockRules,
            certificateLimit: () => 3,
            certificateWeight: (_state, certificate) => (certificate.id === 'R:share:7' ? 0 : 1)
        }
        const buy = (certificateId: string) =>
            evaluateSharePurchase(
                state,
                { playerId: TestPresident.playerId, buyer: TestPresident, certificateId },
                rules
            )
        expect(exceedsStockLimits(state, TestPresident, rules)).toBe(true)
        expect(mustSellShares(state, TestPresident.playerId, rules)).toBe(false)
        expect(buy('R:share:7').details).toBeDefined()
        expect(buy('R:share:8').reason).toBe('The purchase exceeds the certificate limit.')

        giveCertificate(state, 'R:share:4', { kind: 'player', playerId: TestBystanderId })
        expect(mustSellShares(state, TestPresident.playerId, rules)).toBe(true)
        expect(buy('R:share:7').reason).toBe('Sell down to the stock limits before buying.')
    })

    it('hold an owner over the ownership limit only beyond any exemption they have', () => {
        const state = pricedStockState()
        const rules: StockRules = { ...pricedStockRules, ownershipLimit: () => 40 }
        expect(exceedsStockLimits(state, TestPresident, rules)).toBe(true)
        state.ownershipLimitExemptions = [
            { owner: TestPresident, companyId: 'R', maximumShares: 5 }
        ]
        expect(exceedsStockLimits(state, TestPresident, rules)).toBe(false)
    })
})
