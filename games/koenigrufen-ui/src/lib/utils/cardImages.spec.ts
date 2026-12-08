import { describe, expect, it } from 'vitest'
import { retriedArt } from './cardImages.js'

describe('card art retries', () => {
    it('asks for the same face first, then with a fresh query each time', () => {
        expect(retriedArt('/a/trump-1.webp', 0)).toBe('/a/trump-1.webp')
        expect(retriedArt('/a/trump-1.webp', 2)).toBe('/a/trump-1.webp?retry=2')
        expect(retriedArt('/a/trump-1.webp?v=3', 1)).toBe('/a/trump-1.webp?v=3&retry=1')
    })
})
