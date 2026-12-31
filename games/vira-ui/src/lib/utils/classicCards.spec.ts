import { describe, expect, it } from 'vitest'
import { Deck } from '@tabletop/vira'
import { classicFace } from './classicCards.js'

describe('the classic pack', () => {
    it('has a face of its own for every card', () => {
        const faces = Deck.map((card) => classicFace(card.id))
        expect(faces).not.toContain(undefined)
        expect(new Set(faces).size).toBe(52)
    })
})
