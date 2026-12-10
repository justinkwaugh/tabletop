import { describe, expect, it } from 'vitest'
import { dealOrder } from './dealAnimator.js'

describe('the deal', () => {
    it('goes clockwise from the dealer’s left, four packets of three each', () => {
        expect(dealOrder(['a', 'b', 'c'], 'c')).toEqual([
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
        expect(dealOrder(['a', 'b', 'c'], 'a').slice(0, 3)).toEqual(['b', 'c', 'a'])
    })
})
