import { describe, expect, it } from 'vitest'
import { OathType } from '@tabletop/oath'
import { goalCards } from './goalCards.js'

describe('the four goal cards, the sworn Oath first (R-2.10, R-3.3.1)', () => {
    it('puts each sworn Oath first, the other three in a fixed order', () => {
        const order = (sworn: OathType) => goalCards(sworn).map((card) => card.oathType)
        expect(order(OathType.Supremacy)).toEqual([
            OathType.Supremacy,
            OathType.Protection,
            OathType.Devotion,
            OathType.ThePeople
        ])
        expect(order(OathType.Protection)).toEqual([
            OathType.Protection,
            OathType.Supremacy,
            OathType.Devotion,
            OathType.ThePeople
        ])
        expect(order(OathType.Devotion)).toEqual([
            OathType.Devotion,
            OathType.Supremacy,
            OathType.Protection,
            OathType.ThePeople
        ])
        expect(order(OathType.ThePeople)).toEqual([
            OathType.ThePeople,
            OathType.Supremacy,
            OathType.Protection,
            OathType.Devotion
        ])
    })

    it('tags the sworn Oath "This game" and each other card with its Oath', () => {
        const cards = goalCards(OathType.ThePeople)
        expect(cards.map((card) => card.tag)).toEqual([
            'This game',
            'Supremacy',
            'Protection',
            'Devotion'
        ])
        expect(cards.map((card) => card.thisGame)).toEqual([true, false, false, false])
        expect(goalCards(OathType.Supremacy).map((card) => card.tag)).toEqual([
            'This game',
            'Protection',
            'Devotion',
            'The People'
        ])
    })

    it('shows each Oath’s own printed card', () => {
        for (const sworn of Object.values(OathType)) {
            for (const card of goalCards(sworn)) {
                expect(card.imageSrc, card.oathType).toContain(`goal.${card.oathType}`)
            }
        }
    })

    it('names each card’s Oath and both its goals in words, "this game" on the first', () => {
        expect(goalCards(OathType.ThePeople).map((card) => card.alt)).toEqual([
            "Oath of the People, this game: Oathkeeper holds the People's Favor; Successor holds the Darkest Secret",
            'Oath of Supremacy: Oathkeeper rules the most sites; Successor holds the most relics and banners',
            "Oath of Protection: Oathkeeper holds the most relics and banners; Successor holds the People's Favor",
            'Oath of Devotion: Oathkeeper holds the Darkest Secret; Successor holds the Grand Scepter'
        ])
        expect(goalCards(OathType.Devotion)[0].alt).toBe(
            'Oath of Devotion, this game: Oathkeeper holds the Darkest Secret; Successor holds the Grand Scepter'
        )
    })
})
