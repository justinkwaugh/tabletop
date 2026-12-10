import { describe, expect, it } from 'vitest'
import { tallyMarks, tallyText } from './tally.js'

describe('the sticks and potatoes on the slate', () => {
    it('strikes a potato through for each stick, then shows what is left', () => {
        expect(tallyMarks({ sticks: 3, potatoes: 1 })).toEqual([['cancelled', 'stick', 'stick']])
        expect(tallyMarks({ sticks: 0, potatoes: 2 })).toEqual([['potato', 'potato']])
    })

    it('groups the marks in fives', () => {
        expect(tallyMarks({ sticks: 7, potatoes: 0 }).map((group) => group.length)).toEqual([5, 2])
    })

    it('has no marks before any are earned', () => {
        expect(tallyMarks({ sticks: 0, potatoes: 0 })).toEqual([])
    })

    it('reads the net score in numbers', () => {
        expect(tallyText({ sticks: 3, potatoes: 1 })).toBe('Score +2: 3 sticks, 1 potato')
        expect(tallyText({ sticks: 0, potatoes: 2 })).toBe('Score −2: 0 sticks, 2 potatoes')
    })
})
