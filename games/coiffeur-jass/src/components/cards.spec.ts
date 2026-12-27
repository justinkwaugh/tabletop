import { describe, expect, it } from 'vitest'
import {
    card,
    Direction,
    cardId,
    Deck,
    HandPoints,
    isPuur,
    LastTrickPoints,
    pointsOf,
    Rank,
    strength,
    Suit,
    Suits,
    type TrickRule
} from './cards.js'

const allCards = Deck.map((entry) => entry.id)

function byStrength(suit: Suit, rule: TrickRule) {
    return Deck.filter((entry) => entry.suit === suit)
        .map((entry) => entry.id)
        .toSorted((a, b) => strength(b, rule) - strength(a, rule))
        .map((id) => card(id).rank)
}

describe('the Jass pack', () => {
    it('has 36 cards, nine in each of four suits', () => {
        expect(Deck).toHaveLength(36)
        expect(new Set(allCards).size).toBe(36)
        for (const suit of Suits) {
            expect(Deck.filter((entry) => entry.suit === suit)).toHaveLength(9)
        }
        expect(card('bells-10')).toEqual({ id: 'bells-10', suit: Suit.Bells, rank: Rank.Banner })
    })

    it('is worth 157 with the last trick, with a trump or without', () => {
        for (const trump of [...Suits, undefined]) {
            expect(pointsOf(allCards, trump) + LastTrickPoints).toBe(HandPoints)
        }
    })

    it('counts the trump Under 20 and Nine 14, and the 8s only without a trump', () => {
        const trump = Suit.Roses
        expect(
            pointsOf(
                Deck.filter((entry) => entry.suit === trump).map((entry) => entry.id),
                trump
            )
        ).toBe(62)
        expect(
            pointsOf(
                Deck.filter((entry) => entry.suit === Suit.Acorns).map((entry) => entry.id),
                trump
            )
        ).toBe(30)
        expect(pointsOf([cardId(Suit.Acorns, Rank.Eight)], trump)).toBe(0)
        expect(pointsOf([cardId(Suit.Acorns, Rank.Eight)], undefined)).toBe(8)
    })

    it('ranks plain suits A K O U 10 9 8 7 6 and trumps U 9 A K O 10 8 7 6', () => {
        expect(byStrength(Suit.Shields, Suit.Bells)).toEqual([
            'A',
            'K',
            'O',
            'U',
            '10',
            '9',
            '8',
            '7',
            '6'
        ])
        expect(byStrength(Suit.Bells, Suit.Bells)).toEqual([
            'U',
            '9',
            'A',
            'K',
            'O',
            '10',
            '8',
            '7',
            '6'
        ])
        expect(isPuur('bells-U', Suit.Bells)).toBe(true)
        expect(isPuur('shields-U', Suit.Bells)).toBe(false)
        expect(isPuur('bells-U', Direction.Obenabe)).toBe(false)
    })

    it('turns every suit upside down in Undenufe', () => {
        expect(byStrength(Suit.Bells, Direction.Undenufe)).toEqual([
            '6',
            '7',
            '8',
            '9',
            '10',
            'U',
            'O',
            'K',
            'A'
        ])
        expect(byStrength(Suit.Bells, Direction.Obenabe)).toEqual(
            byStrength(Suit.Shields, Suit.Bells)
        )
    })
})
