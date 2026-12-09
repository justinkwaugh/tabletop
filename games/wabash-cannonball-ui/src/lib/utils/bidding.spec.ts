import { describe, expect, it } from 'vitest'
import { affordable, stepBid } from './bidding.js'

const range = { lowest: 11, highest: 30 }

describe('the bid stepper', () => {
    it('steps a dollar at a time between the smallest bid and the bidder’s cash', () => {
        expect(stepBid(11, 1, range)).toBe(12)
        expect(stepBid(12, -1, range)).toBe(11)
    })

    it('stops at the smallest bid and at the bidder’s cash', () => {
        expect(stepBid(11, -1, range)).toBe(11)
        expect(stepBid(30, 1, range)).toBe(30)
        expect(stepBid(45, 0, range)).toBe(30)
        expect(stepBid(3, 0, range)).toBe(11)
    })

    it('offers a bid only when the bidder can pay the smallest one', () => {
        expect(affordable(range)).toBe(true)
        expect(affordable({ lowest: 11, highest: 11 })).toBe(true)
        expect(affordable({ lowest: 11, highest: 10 })).toBe(false)
    })
})
