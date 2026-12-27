import { expect, it } from 'vitest'
import { createOrdinaryShareCertificates } from '../finance/finance.js'
import type { StockRules } from '../stock/stockRules.js'
import type { CompanyRules } from './companyRules.js'
import { evaluateCompanyStart } from './companyStart.js'
import {
    TestCompanyId,
    TestMarket,
    TestPresident,
    minimalCompanyRules,
    minimalPlayState,
    minimalStockRules
} from '../testing/index.js'

const ipo = { owner: { kind: 'bank' }, poolId: 'ipo' } as const
const companyRules: CompanyRules = {
    ...minimalCompanyRules,
    startMarketSpaces: () => ['0:1'],
    startTerms: (_state, _companyId, buyer, marketSpaceId) => ({
        price: 2 * TestMarket.space(marketSpaceId).price,
        recipient: { kind: 'bank' },
        payers: [buyer]
    })
}

function start(cash: number, stockRules: Partial<StockRules> = {}) {
    const state = minimalPlayState()
    state.cash.push({ owner: TestPresident, amount: cash })
    state.certificatePools.push({ id: 'ipo', owner: ipo.owner })
    state.certificates = createOrdinaryShareCertificates(
        TestCompanyId,
        Array.from({ length: 8 }, () => ipo),
        ipo
    )
    return evaluateCompanyStart(
        state,
        {
            playerId: TestPresident.playerId,
            buyer: TestPresident,
            companyId: TestCompanyId,
            marketSpaceId: '0:1'
        },
        { ...minimalStockRules, ...stockRules },
        companyRules
    )
}

it('starts a company at par, its president paying the start terms', () => {
    expect(start(220).details).toMatchObject({ parPrice: 110, price: 220 })
})

it.each<[string, number, Partial<StockRules>, string]>([
    ['the buyer cannot pay', 219, {}, 'The buyer cannot afford this purchase.'],
    [
        'it passes the certificate limit',
        220,
        { certificateLimit: () => 0 },
        'The purchase exceeds the certificate limit.'
    ],
    [
        'it passes the ownership limit',
        220,
        { ownershipLimit: () => 10 },
        'The purchase exceeds the ownership limit.'
    ]
])('refuses a company start when %s', (_name, cash, stockRules, reason) => {
    expect(start(cash, stockRules).reason).toBe(reason)
})
