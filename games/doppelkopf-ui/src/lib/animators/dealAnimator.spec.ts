import { describe, expect, it } from 'vitest'
import { dealOrder } from './dealAnimator.js'

describe('the deal', () => {
    it('goes round four times from the dealer’s left, three cards at a time', () => {
        const order = dealOrder(['a', 'b', 'c', 'd'], 'b', 12)
        expect(order).toHaveLength(16)
        expect(order.slice(0, 5).map(({ playerId }) => playerId)).toEqual(['c', 'd', 'a', 'b', 'c'])
        expect(order.every(({ count }) => count === 3)).toBe(true)
    })

    it('ends with a single card each without the nines', () => {
        const order = dealOrder(['a', 'b', 'c', 'd'], 'b', 10)
        expect(order.map(({ count }) => count)).toEqual([...Array(12).fill(3), 1, 1, 1, 1])
        expect(order.slice(12).map(({ playerId }) => playerId)).toEqual(['c', 'd', 'a', 'b'])
    })
})
