import { describe, expect, it } from 'vitest'
import {
    costCount,
    costOfPrice,
    costWords,
    gainedCount,
    priceCount,
    type CostPiece
} from './costTab.js'

describe('the cost tab (contract: Pick conventions)', () => {
    it('a price in goods becomes its pieces, in the order of the goods', () => {
        expect(costOfPrice({ food: 1 })).toEqual([{ kind: 'good', good: 'food', count: 1 }])
        expect(costOfPrice({ wood: 1, iron: 2 })).toEqual([
            { kind: 'good', good: 'iron', count: 2 },
            { kind: 'good', good: 'wood', count: 1 }
        ])
        expect(costOfPrice({})).toEqual([])
    })

    it('its words name each piece in full, never "s" for shillings', () => {
        const costs: CostPiece[] = [
            { kind: 'shilling', count: 3 },
            { kind: 'good', good: 'food', count: 1 },
            { kind: 'marker', count: 1 },
            { kind: 'writ', count: 2 },
            { kind: 'seal', count: 1 },
            { kind: 'vp', count: 2 }
        ]
        const words = costWords(costs)
        expect(words).toBe('3 shillings, 1 food, 1 marker, 2 writs, 1 seal, 2 vp')
        expect(words).not.toMatch(/\d+s\b/)
        expect(costWords([{ kind: 'shilling', count: 1 }])).toBe('1 shilling')
    })

    it('a cost of one is its picture alone; two or more says the plain number, with no sign', () => {
        expect([1, 2, 3, 13].map(costCount)).toEqual([undefined, '2', '3', '13'])
    })

    it('R-4.6.2 a guild’s price always says its number, one included', () => {
        expect([1, 3].map(priceCount)).toEqual(['1', '3'])
    })

    it('what a payment gives keeps its number, one included', () => {
        expect([1, 3].map(gainedCount)).toEqual(['+1', '+3'])
    })
})
