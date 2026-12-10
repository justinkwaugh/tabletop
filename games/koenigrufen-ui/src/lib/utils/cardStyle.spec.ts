import { describe, expect, it } from 'vitest'
import {
    CardDeck,
    cardLabel,
    cardTitle,
    cardWidthShare,
    chosenDeck,
    deckChoices,
    openCardTag,
    romanNumeral,
    StandardStyle
} from './cardStyle.js'

const uniform = { uniformPips: true, deck: CardDeck.TarotNouveau }
const classic = { uniformPips: false, deck: CardDeck.IndustrieUndGlueck }

describe('card labels', () => {
    it('names trumps by their corner number and the Sküs by name', () => {
        expect(cardLabel('trump-21', StandardStyle)).toBe('21')
        expect(cardLabel('trump-4', StandardStyle)).toBe('4')
        expect(cardLabel('trump-22', StandardStyle)).toBe('Sküs')
    })

    it('names the Industrie und Glück trumps by their Roman numerals, with IIII for four', () => {
        expect(romanNumeral(4)).toBe('IIII')
        expect(romanNumeral(19)).toBe('XIX')
        expect(romanNumeral(14)).toBe('XIV')
        expect(romanNumeral(9)).toBe('IX')
        expect(cardLabel('trump-21', classic)).toBe('XXI')
        expect(cardLabel('trump-22', classic)).toBe('Sküs')
        expect(cardLabel('hearts-1', { ...classic, uniformPips: true })).toBe('10♥')
    })

    it('adds the number to an Industrie und Glück trump’s name on the card, not in the history', () => {
        expect(cardTitle('trump-12', classic)).toBe('XII (12)')
        expect(cardTitle('trump-4', classic)).toBe('IIII (4)')
        expect(cardTitle('trump-22', classic)).toBe('Sküs')
        expect(cardTitle('trump-12', StandardStyle)).toBe('12')
        expect(cardTitle('spades-K', classic)).toBe('K♠')
        expect(cardLabel('trump-12', classic)).toBe('XII')
    })

    it('draws each pack in its own proportion, at the same height', () => {
        const height = 9 / 5
        expect(cardWidthShare(StandardStyle) / height).toBeCloseTo(229 / 432)
        expect(cardWidthShare(classic) / height).toBeCloseTo(239 / 432)
        expect(cardWidthShare({ ...StandardStyle, deck: CardDeck.Minimal })).toBe(1)
    })

    it('shows red pips 1 2 3 4 as 10 9 8 7 with uniform pips', () => {
        expect(cardLabel('hearts-1', StandardStyle)).toBe('1♥')
        expect(cardLabel('hearts-1', uniform)).toBe('10♥')
        expect(cardLabel('diamonds-4', uniform)).toBe('7♦')
        expect(cardLabel('spades-7', uniform)).toBe('7♠')
        expect(cardLabel('clubs-K', uniform)).toBe('K♣')
    })
})

describe('the chosen pack', () => {
    it('is the Minimal pack whenever it is chosen, else the Industrie und Glück if chosen', () => {
        expect(chosenDeck({ classicDeck: false, minimalDeck: false })).toBe(CardDeck.TarotNouveau)
        expect(chosenDeck({ classicDeck: true, minimalDeck: false })).toBe(
            CardDeck.IndustrieUndGlueck
        )
        expect(chosenDeck({ classicDeck: true, minimalDeck: true })).toBe(CardDeck.Minimal)
    })

    it('is saved as the two switches, so each pack reads back as itself', () => {
        for (const deck of Object.values(CardDeck)) {
            expect(chosenDeck(deckChoices(deck))).toBe(deck)
        }
    })

    it('names Minimal trumps by number, like the Tarot Nouveau', () => {
        const minimal = { ...StandardStyle, deck: CardDeck.Minimal }
        expect(cardLabel('trump-14', minimal)).toBe('14')
        expect(cardTitle('trump-14', minimal)).toBe('14')
        expect(cardLabel('trump-22', minimal)).toBe('Sküs')
    })
})

describe('the tag on an open Industrie und Glück card', () => {
    const style = { deck: CardDeck.IndustrieUndGlueck, uniformPips: false }
    it('names suit cards by rank and suit, trumps by Arabic number', () => {
        expect(openCardTag('hearts-K', style)).toEqual({ text: 'K♥', red: true })
        expect(openCardTag('spades-10', style)).toEqual({ text: '10♠', red: false })
        expect(openCardTag('trump-18', style)).toEqual({ text: '18', red: false })
        expect(openCardTag('trump-22', style)).toEqual({ text: 'Sküs', red: false })
    })
})
