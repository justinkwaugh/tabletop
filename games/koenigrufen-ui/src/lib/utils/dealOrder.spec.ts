import { describe, expect, it } from 'vitest'
import { dealOrder } from './dealOrder.js'

describe('the deal', () => {
    it('gives a packet to each player after the dealer, the talon, then each player again', () => {
        const packets = dealOrder(['a', 'b', 'c', 'd'], 'b')
        expect(packets.map(({ to }) => to)).toEqual([
            'c',
            'd',
            'a',
            'b',
            'talon',
            'c',
            'd',
            'a',
            'b'
        ])
        expect(packets.reduce((cards, { size }) => cards + size, 0)).toBe(54)
    })
})
