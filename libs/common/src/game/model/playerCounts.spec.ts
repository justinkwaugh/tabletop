import { describe, expect, it } from 'vitest'
import { normalizePlayerCounts, playerCountsText } from './playerCounts.js'

describe('normalizePlayerCounts', () => {
    it('sorts and removes repeats', () => {
        expect(normalizePlayerCounts([5, 3, 5])).toEqual([3, 5])
    })

    it('lists nothing for a single count', () => {
        expect(normalizePlayerCounts([4, 4])).toBeUndefined()
    })
})

describe('playerCountsText', () => {
    it.each([
        [[3, 5], 'en', '3 or 5'],
        [[3, 4], 'en', '3 or 4'],
        [[3, 4, 5], 'en', '3–5'],
        [[2, 3, 4, 6], 'en', '2–4 or 6'],
        [[2, 4, 6], 'en', '2, 4, or 6'],
        [[3, 5], 'de', '3 oder 5']
    ])('writes %j in %s as %s', (counts, locale, text) => {
        expect(playerCountsText(counts, locale)).toBe(text)
    })
})
