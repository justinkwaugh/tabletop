import { describe, expect, it } from 'vitest'
import { isMajor, minorCard, PAGE, Suit } from '@tabletop/card-territory'
import { lookUrl, PYRAMID_LOOKS } from '@tabletop/card-territory-ui'
import { DOPPELGANGER, PORTAL } from '@tabletop/zarcana'
import { useZarcanaCards, zarcanaCoinFaces } from './cardFaces.js'

describe("Zarcana's coins", () => {
    it("shows royalty wild, but as its suit's power where the Fool turned it over", () => {
        const page = minorCard(Suit.Swords, PAGE)
        expect(zarcanaCoinFaces(page, 'hand')).toEqual(['any'])
        expect(zarcanaCoinFaces(page, 'board')).toEqual(['any'])
        expect(zarcanaCoinFaces(page, 'turnedOver')).toEqual(['sword'])
    })

    it("shows a pip card's suit wherever it is", () => {
        const two = minorCard(Suit.Cups, 2)
        expect(zarcanaCoinFaces(two, 'hand')).toEqual(['cup'])
        expect(zarcanaCoinFaces(two, 'board')).toEqual(['cup'])
    })

    it('gives every major and extra card one coin of its own', () => {
        const cards = [
            ...Array.from({ length: 22 }, (_, id) => id).filter(isMajor),
            PORTAL,
            DOPPELGANGER
        ]
        for (const cardId of cards) expect(zarcanaCoinFaces(cardId, 'board')).toHaveLength(1)
    })
})

describe("Zarcana's pyramids", () => {
    it('have a picture for every way they point', () => {
        useZarcanaCards()
        expect(PYRAMID_LOOKS.filter((look) => lookUrl(look) === undefined)).toEqual([])
    })
})
