import { describe, expect, it } from 'vitest'
import { PassableBidding } from '@tabletop/common'
import type { CompanySale } from '@tabletop/18xx'
import { buyingPower, type BuyingPowerRules } from './buyingPower.js'

// NYOW is for sale; alex presides it and BESS, blair presides PLE and UR, casey presides WC,
// which sits in the acquisition zone.
const limits: Record<string, number> = { BESS: 500, PLE: 297, UR: 5, WC: 0 }
const owners: Record<string, string> = { BESS: 'alex', PLE: 'blair', UR: 'blair', WC: 'casey' }
const rules: BuyingPowerRules<object> = {
    candidateBuyers: () => [
        { companyId: 'PLE', playerId: 'blair' },
        { companyId: 'UR', playerId: 'blair' },
        { companyId: 'WC', playerId: 'casey', zone: 'acquisition' },
        { companyId: 'BESS', playerId: 'alex' }
    ],
    buyerLimit: (_state, buyerId) => limits[buyerId],
    minimumBid: () => 10,
    bidCeiling: (_state, _sale, playerId) =>
        playerId === 'alex'
            ? 10
            : Math.max(
                  0,
                  ...Object.keys(owners)
                      .filter((id) => owners[id] === playerId && id !== 'WC')
                      .map((id) => limits[id])
              )
}
const state = {}
const bidding = PassableBidding.openWithoutBid('sale', ['blair', 'casey', 'alex'])
const sale: CompanySale = {
    companyId: 'NYOW',
    kind: 'acquisition',
    bidding: new PassableBidding(bidding).pass('blair')
}

describe('buying power in the acquisition round', () => {
    const power = buyingPower(rules, state, sale, 'alex')

    it('lists every candidate company, most it could pay first', () => {
        expect(power.buyers.map((buyer) => [buyer.companyId, buyer.limit, buyer.reaches])).toEqual([
            ['BESS', 500, true],
            ['PLE', 297, true],
            ['UR', 5, false],
            ['WC', 0, false]
        ])
        expect(power.buyers.find((buyer) => buyer.companyId === 'WC')?.zone).toBe('acquisition')
    })

    it('gives each bidder in seat order their status, ceiling and companies that can pay', () => {
        expect(power.minimum).toBe(10)
        expect(power.bidders).toEqual([
            {
                playerId: 'blair',
                status: 'passed',
                ownsTarget: false,
                ceiling: 297,
                buyerIds: ['PLE']
            },
            { playerId: 'casey', status: 'to-bid', ownsTarget: false, ceiling: 0, buyerIds: [] },
            { playerId: 'alex', status: 'in', ownsTarget: true, ceiling: 10, buyerIds: ['BESS'] }
        ])
    })
})
