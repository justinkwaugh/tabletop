import { describe, expect, it } from 'vitest'
import { heldCards, isHiddenCard } from './hiddenHand.js'

describe('the cards of a hand', () => {
    it('are its own where the viewer may see them', () => {
        expect(heldCards({ hand: [0, 21, 7], handCount: 3 })).toEqual([0, 21, 7])
        expect([0, 21, 7].some(isHiddenCard)).toBe(false)
    })

    it('are as many hidden ones where they may not, the same ones as others come and go', () => {
        const three = heldCards({ handCount: 3 })
        expect(three).toHaveLength(3)
        expect(three.every(isHiddenCard)).toBe(true)
        expect(heldCards({ handCount: 5 }).slice(0, 3)).toEqual(three)
        expect(heldCards({ handCount: 0 })).toEqual([])
    })
})
