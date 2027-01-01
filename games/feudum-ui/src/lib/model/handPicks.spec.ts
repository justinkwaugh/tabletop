import { describe, expect, it } from 'vitest'
import { pressHandCard, pressSulfur, saltpeterCard } from './handPicks.js'

const Four = ['migrate', 'move', 'tax', 'guild'] as const
const Both = { saltpeter: true, sulfur: true }
const Neither = { saltpeter: false, sulfur: false }

describe('the hand picks (R-3.1, R-3.3)', () => {
    it('a press picks a card, and a second press drops it', () => {
        const picked = pressHandCard({ cards: [] }, 'tax', Neither)
        expect(picked).toEqual({ hand: { cards: ['tax'] } })
        expect(pressHandCard({ cards: ['tax'] }, 'tax', Neither)).toEqual({ hand: { cards: [] } })
    })

    it('a fifth card spends a saltpeter on the pouch, and dropping any card takes it back', () => {
        const five = pressHandCard({ cards: [...Four] }, 'conquer', Both)
        expect(five).toEqual({ hand: { cards: [...Four, 'conquer'], pouchGood: 'saltpeter' } })
        const hand = { cards: [...Four, 'conquer'] as const, pouchGood: 'saltpeter' as const }
        expect(saltpeterCard(hand)).toBe('conquer')
        expect(pressHandCard(hand, 'conquer', Both)).toEqual({ hand: { cards: [...Four] } })
        expect(pressHandCard(hand, 'move', Both)).toEqual({
            hand: { cards: ['migrate', 'tax', 'guild', 'conquer'] }
        })
    })

    it('without saltpeter a fifth card is refused for it; with sulfur on the pouch, for the sulfur', () => {
        const four = { cards: [...Four] }
        expect(pressHandCard(four, 'conquer', Neither)).toEqual({ refused: 'saltpeter' })
        expect(pressHandCard({ ...four, pouchGood: 'sulfur' }, 'conquer', Both)).toEqual({
            refused: 'sulfur'
        })
        const five = { cards: [...Four, 'conquer'] as const, pouchGood: 'saltpeter' as const }
        expect(pressHandCard(five, 'repeat', Both)).toEqual({ refused: 'full' })
    })

    it('the sulfur goes on and comes off; held five cards, it is refused', () => {
        expect(pressSulfur({ cards: ['tax'] }, Both)).toEqual({
            cards: ['tax'],
            pouchGood: 'sulfur'
        })
        expect(pressSulfur({ cards: ['tax'], pouchGood: 'sulfur' }, Both)).toEqual({
            cards: ['tax']
        })
        expect(pressSulfur({ cards: ['tax'] }, Neither)).toBeUndefined()
        const five = { cards: [...Four, 'conquer'] as const, pouchGood: 'saltpeter' as const }
        expect(pressSulfur(five, Both)).toBeUndefined()
    })

    it('dropping a card keeps the sulfur on the pouch', () => {
        expect(pressHandCard({ cards: ['tax'], pouchGood: 'sulfur' }, 'tax', Both)).toEqual({
            hand: { cards: [], pouchGood: 'sulfur' }
        })
    })
})
