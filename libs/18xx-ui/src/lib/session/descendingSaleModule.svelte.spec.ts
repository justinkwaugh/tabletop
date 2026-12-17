import { describe, expect, it } from 'vitest'
import { minimalPlayState, TestPlayerId } from '@tabletop/18xx/testing'
import type { AuctionAward, DescendingSaleRules } from '@tabletop/18xx'
import { DescendingSaleModule } from './descendingSaleModule.svelte.js'
import { testSession } from './moduleTestSession.js'

const rules: DescendingSaleRules = {
    lots: () => [
        { id: 'P', name: 'Private', price: 40 },
        { id: 'Q', name: 'Other private', price: 70 }
    ],
    floor: (lotId) => (lotId === 'P' ? 10 : 40),
    reduction: 5,
    award: () => {},
    income: () => []
}

function sale(
    valid: string[],
    prices: Record<string, number>,
    awards: AuctionAward[] = [],
    saleRules: DescendingSaleRules = rules
) {
    const state = {
        ...minimalPlayState(),
        cash: [
            { owner: { kind: 'bank' as const }, amount: 'unlimited' as const },
            { owner: { kind: 'player' as const, playerId: TestPlayerId }, amount: 50 }
        ],
        machineState: 'DescendingSale',
        descendingSale: {
            prices,
            playerId: TestPlayerId,
            passedPlayerIds: [],
            awards,
            completed: false
        }
    }
    const harness = testSession(state, { descendingSaleRules: saleRules }, valid)
    return { ...harness, module: new DescendingSaleModule(harness.session) }
}

describe('DescendingSaleModule', () => {
    it('lists each lot still on sale with its price, floor and next cut', () => {
        const { module } = sale(['BuyLotAtPrice', 'LowerLotPrice'], { P: 15, Q: 70 })
        expect(module.active).toBe(true)
        expect(module.playerCash).toBe(50)
        expect(module.lots).toEqual([
            { id: 'P', price: 15, floor: 10, atFloor: false, loweredPrice: 10, timesLowered: 5 },
            { id: 'Q', price: 70, floor: 40, atFloor: false, loweredPrice: 65, timesLowered: 0 }
        ])
    })

    it('counts the cuts to each lot, on sale or sold', () => {
        const { module } = sale(['BuyLotAtPrice', 'LowerLotPrice'], { P: 10, Q: 70 })
        expect(module.timesLowered('P')).toBe(6)
        expect(module.timesLowered('Q')).toBe(0)
        const sold = sale(['LowerLotPrice'], { Q: 50 }, [
            { lotId: 'P', playerId: TestPlayerId, price: 30 }
        ]).module
        expect(sold.timesLowered('P')).toBe(2)
        expect(sold.timesLowered('Q')).toBe(4)
    })

    it('counts a last cut that stops at the floor as one, as 1839’s ƒ20 cuts to nothing', () => {
        const { module } = sale(['LowerLotPrice'], { P: 0, Q: 10 }, [], {
            ...rules,
            floor: () => 0,
            reduction: 20
        })
        expect(module.timesLowered('P')).toBe(2)
        expect(module.timesLowered('Q')).toBe(3)
    })

    it('buys what the player can afford and cuts what is above its floor, one action each', async () => {
        const { module, applied } = sale(['BuyLotAtPrice', 'LowerLotPrice'], { P: 10, Q: 70 })
        expect(module.canBuy('P')).toBe(true)
        expect(module.canBuy('Q')).toBe(false)
        expect(module.canLower('P')).toBe(false)
        expect(module.canLower('Q')).toBe(true)
        expect(module.passOffered).toBe(false)
        await module.lower('Q')
        await module.buy('P')
        expect(applied).toMatchObject([
            { type: 'LowerLotPrice', lotId: 'Q' },
            { type: 'BuyLotAtPrice', lotId: 'P' }
        ])
    })

    it('offers Pass to a player who owns a lot', async () => {
        const award = { lotId: 'P', playerId: TestPlayerId, price: 40 }
        const { module, applied } = sale(['LowerLotPrice', 'PassDescendingSale'], { Q: 70 }, [
            award
        ])
        expect(module.passOffered).toBe(true)
        expect(module.awards).toEqual([award])
        await module.pass()
        expect(applied).toMatchObject([{ type: 'PassDescendingSale' }])
    })
})
