import { describe, expect, it } from 'vitest'
import { deckOf } from '@tabletop/doppelkopf'
import { cardArt, retriedArt } from './cardImages.js'

describe('card art', () => {
    it('has a face for every card, shared by both copies', () => {
        const faces = new Set(deckOf(false).map((card) => cardArt(card.id)))
        expect(faces.size).toBe(24)
    })

    it('asks again at a new address', () => {
        expect(retriedArt('/a.webp', 0)).toBe('/a.webp')
        expect(retriedArt('/a.webp', 2)).toBe('/a.webp?retry=2')
        expect(retriedArt('/a.webp?v=1', 1)).toBe('/a.webp?v=1&retry=1')
    })
})
