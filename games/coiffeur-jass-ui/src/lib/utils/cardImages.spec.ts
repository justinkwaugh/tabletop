import { Deck } from '@tabletop/coiffeur-jass'
import { describe, expect, it } from 'vitest'
import { cardArt, retriedArt } from './cardImages.js'

describe('the pictures of a card style', () => {
    it('has a picture of its own for every card of the 1850 pack', () => {
        const pictures = Deck.map(({ id }) => cardArt(id, 'swiss1850'))
        expect(pictures).not.toContain(undefined)
        expect(new Set(pictures).size).toBe(36)
    })

    it('has none in the drawn styles', () => {
        expect(cardArt('bells-A', 'swiss')).toBeUndefined()
        expect(cardArt('bells-A', 'french')).toBeUndefined()
    })

    it('asks for a failed picture under a new address', () => {
        expect(retriedArt('/a.webp', 0)).toBe('/a.webp')
        expect(retriedArt('/a.webp', 2)).toBe('/a.webp?retry=2')
        expect(retriedArt('/a.webp?v=1', 1)).toBe('/a.webp?v=1&retry=1')
    })
})
