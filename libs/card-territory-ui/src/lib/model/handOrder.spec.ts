import { describe, expect, it } from 'vitest'
import { arranged, moved, readHandOrder } from './handOrder.js'

describe('a hand laid out', () => {
    it("shows in the game's order until laid out", () => {
        expect(arranged(undefined, [3, 1, 2])).toEqual([3, 1, 2])
    })

    it('keeps the order laid out, cards since at the right and cards gone left out', () => {
        expect(arranged([2, 9, 3, 1], [1, 2, 3, 7, 5])).toEqual([2, 3, 1, 7, 5])
    })

    it('moves a card to its new place', () => {
        expect(moved([1, 2, 3, 4], 1, 2)).toEqual([2, 3, 1, 4])
        expect(moved([1, 2, 3, 4], 4, 0)).toEqual([4, 1, 2, 3])
        expect(moved([1, 2, 3, 4], 2, 9)).toEqual([1, 3, 4, 2])
        expect(moved([1, 2], 5, 0)).toEqual([1, 2])
    })

    it('reads only a list of card ids from storage', () => {
        expect(readHandOrder('[3,1,2]')).toEqual([3, 1, 2])
        expect(readHandOrder(null)).toBeUndefined()
        expect(readHandOrder('{"a":1}')).toBeUndefined()
        expect(readHandOrder('[1,"x"]')).toBeUndefined()
        expect(readHandOrder('not json')).toBeUndefined()
    })
})
