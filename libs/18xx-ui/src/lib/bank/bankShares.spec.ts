import { describe, expect, it } from 'vitest'
import { createOrdinaryShareCertificates, type StockRules } from '@tabletop/18xx'
import { minimalPlayState, TestCompanyId, TestPlayerId } from '@tabletop/18xx/testing'
import { Color } from '@tabletop/common'
import { bankShares } from './bankShares.js'

const bank = { kind: 'bank' } as const
const ipo = { owner: bank, poolId: 'ipo' }
const market = { owner: bank, poolId: 'market' }

function positionOf(company: { started?: boolean; closed?: boolean }) {
    return {
        ...minimalPlayState(),
        companies: [{ id: TestCompanyId, kind: 'major', ...company }],
        certificatePools: [
            { id: 'ipo', owner: bank },
            { id: 'market', owner: bank }
        ],
        certificates: createOrdinaryShareCertificates(TestCompanyId, [ipo, market, market], ipo)
    }
}

const purchaseTerms: StockRules['purchaseTerms'] = (_state, certificate, buyer) => {
    if (certificate.president) return 'Not for sale.'
    const price = certificate.poolId === 'ipo' ? 100 : 80
    return { price: price * certificate.shares, recipient: bank, payers: [buyer] }
}
const rules = { purchaseTerms }

describe('the bank’s shares', () => {
    it('lists the bank pool’s shares as a count and the price of one, leaving out the IPO', () => {
        expect(bankShares(positionOf({ started: true }), rules, 'market')).toEqual([
            { companyId: TestCompanyId, shares: 2, price: 80, president: false }
        ])
    })

    it('counts and marks a receivership’s president’s certificate', () => {
        const state = positionOf({ started: true })
        for (const certificate of state.certificates)
            if (certificate.kind === 'share' && certificate.president) certificate.poolId = 'market'
        expect(bankShares(state, rules, 'market')).toEqual([
            { companyId: TestCompanyId, shares: 4, price: 80, president: true }
        ])
        expect(bankShares(state, { purchaseTerms: () => 'Not for sale.' }, 'market')).toEqual([
            { companyId: TestCompanyId, shares: 2, president: true }
        ])
    })

    it('prices one share of a larger certificate, counted once', () => {
        const state = positionOf({ started: true })
        state.certificates = state.certificates.filter(
            (certificate) => certificate.kind === 'share' && certificate.president
        )
        for (const certificate of state.certificates) certificate.poolId = 'market'
        const sold: StockRules['purchaseTerms'] = (_state, _certificate, buyer) => ({
            price: 150,
            recipient: bank,
            payers: [buyer]
        })
        expect(bankShares(state, { purchaseTerms: sold }, 'market')).toEqual([
            { companyId: TestCompanyId, shares: 2, price: 75, president: true }
        ])
    })

    it('sells no shares of a company that has not started or has closed', () => {
        expect(bankShares(positionOf({}), rules, 'market')).toEqual([])
        expect(bankShares(positionOf({ started: true, closed: true }), rules, 'market')).toEqual([])
    })

    it('lists a share that only some players are barred from buying', () => {
        const state = positionOf({ started: true })
        state.players.push({ playerId: 'robin', color: Color.Red })
        const barred: StockRules['purchaseTerms'] = (stock, certificate, buyer) =>
            buyer.kind === 'player' && buyer.playerId === TestPlayerId
                ? 'A player with a loan buys no shares.'
                : purchaseTerms(stock, certificate, buyer)
        expect(bankShares(state, { purchaseTerms: barred }, 'market')).toHaveLength(1)
    })
})
