import { describe, expect, it } from 'vitest'
import { dealOrder } from './dealAnimator.js'

describe('the deal', () => {
    it('goes clockwise from the dealer’s left, a packet of four each, then three of three', () => {
        const order = dealOrder(['a', 'b', 'c'], 'c')
        expect(order.map((packet) => packet.playerId)).toEqual([
            'a',
            'b',
            'c',
            'a',
            'b',
            'c',
            'a',
            'b',
            'c',
            'a',
            'b',
            'c'
        ])
        expect(order.map((packet) => packet.count)).toEqual([4, 4, 4, 3, 3, 3, 3, 3, 3, 3, 3, 3])
        expect(
            dealOrder(['a', 'b', 'c'], 'a')
                .slice(0, 3)
                .map((packet) => packet.playerId)
        ).toEqual(['b', 'c', 'a'])
    })
})
