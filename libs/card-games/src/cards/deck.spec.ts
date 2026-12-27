import { describe, expect, it } from 'vitest'
import { Value } from 'typebox/value'
import { Deck, type CardDefinition } from './deck.js'

const FrenchSuits = ['clubs', 'diamonds', 'hearts', 'spades']
const FrenchRanks = ['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2']
const DalianRanks = ['5', '10', 'J', 'Q', 'K', 'A', '2']

function suited(suits: string[], ranks: string[], copies = 1): CardDefinition[] {
    return suits.flatMap((suit) => ranks.map((rank) => ({ suit, rank, copies })))
}

function idsOf(deck: Deck<CardDefinition>): string[] {
    return deck.cards.map((card) => card.id)
}

describe('a deck', () => {
    it('keeps the order of its definitions, copies together', () => {
        const deck = new Deck([
            { suit: 'clubs', rank: 'Q', copies: 2 },
            { suit: 'spades', rank: 'Q' }
        ])
        expect(idsOf(deck)).toEqual(['clubs-Q-1', 'clubs-Q-2', 'spades-Q'])
        expect(deck.cards.map((card) => card.copy)).toEqual([1, 2, 1])
    })

    it("finds a card by ID with the title's own facts about it", () => {
        const deck = new Deck([{ suit: 'hearts', rank: 'K', points: 5 }])
        expect(deck.card('hearts-K').points).toBe(5)
    })

    it('refuses an ID it does not hold', () => {
        const deck = new Deck(suited(FrenchSuits, ['A']))
        expect(() => deck.card('clubs-K')).toThrow('clubs-K')
    })

    it('refuses two definitions that make the same ID', () => {
        expect(() => new Deck([{ rank: 'joker' }, { rank: 'joker' }])).toThrow()
    })
})

describe('the card ID schema', () => {
    it('accepts exactly the IDs in the deck', () => {
        const deck = new Deck(suited(FrenchSuits, ['A', '10'], 2))
        expect(idsOf(deck).every((id) => Value.Check(deck.cardIdSchema, id))).toBe(true)
        for (const id of ['clubs-A', 'clubs-A-3', 'clubs-9-1', 'xclubs-A-1', 'clubs-A-1x', '']) {
            expect(Value.Check(deck.cardIdSchema, id)).toBe(false)
        }
    })

    it('takes pattern characters in a rank literally', () => {
        const deck = new Deck([{ suit: 'red', rank: '+2' }])
        expect(Value.Check(deck.cardIdSchema, 'red-+2')).toBe(true)
        expect(Value.Check(deck.cardIdSchema, 'red--2')).toBe(false)
    })
})

describe('decks across the family', () => {
    it("makes Doppelkopf's 48 cards, and 40 without the nines", () => {
        const points: Record<string, number> = { A: 11, '10': 10, K: 4, Q: 3, J: 2, '9': 0 }
        const deck = new Deck(
            suited(
                ['clubs', 'spades', 'hearts', 'diamonds'],
                ['A', '10', 'K', 'Q', 'J', '9'],
                2
            ).map((definition) => ({ ...definition, points: points[definition.rank] }))
        )
        expect(deck.cards).toHaveLength(48)
        expect(idsOf(deck).slice(0, 4)).toEqual([
            'clubs-A-1',
            'clubs-A-2',
            'clubs-10-1',
            'clubs-10-2'
        ])
        expect(idsOf(deck).at(-1)).toBe('diamonds-9-2')
        expect(deck.cards.reduce((sum, card) => sum + card.points, 0)).toBe(240)
        expect(deck.cards.filter((card) => card.rank !== '9')).toHaveLength(40)
    })

    it("makes Guan Dan's 108 cards from two packs with jokers", () => {
        const deck = new Deck([
            ...suited(FrenchSuits, FrenchRanks, 2),
            { rank: 'small-joker', copies: 2 },
            { rank: 'big-joker', copies: 2 }
        ])
        expect(deck.cards).toHaveLength(108)
        expect(deck.card('big-joker-2').suit).toBeUndefined()
    })

    it("makes Dalian Red 5's 60 cards by stripping ranks from two packs", () => {
        const deck = new Deck([
            ...suited(FrenchSuits, FrenchRanks, 2).filter(({ rank }) => DalianRanks.includes(rank)),
            { rank: 'small-joker', copies: 2 },
            { rank: 'big-joker', copies: 2 }
        ])
        expect(deck.cards).toHaveLength(60)
    })

    it("makes French Tarot's 78 cards, with the Excuse outside every suit", () => {
        const trumps = Array.from({ length: 21 }, (_, index) => String(index + 1))
        const deck = new Deck([
            ...suited(['trump'], trumps),
            ...suited(FrenchSuits, [
                'K',
                'Q',
                'C',
                'J',
                '10',
                '9',
                '8',
                '7',
                '6',
                '5',
                '4',
                '3',
                '2',
                '1'
            ]),
            { rank: 'excuse' }
        ])
        expect(deck.cards).toHaveLength(78)
        expect(deck.card('excuse').suit).toBeUndefined()
        expect(deck.card('trump-21').suit).toBe('trump')
    })

    it('makes a deck whose cards are nothing but their colour', () => {
        const deck = new Deck(['red', 'blue', 'green'].map((suit) => ({ suit, copies: 10 })))
        expect(deck.cards).toHaveLength(30)
        expect(deck.card('red-10').suit).toBe('red')
    })

    it('makes a deck of colours with a different number of copies per card', () => {
        const colours = ['red', 'blue']
        const deck = new Deck([
            ...suited(colours, ['0']),
            ...suited(colours, ['1', '2', 'skip'], 2),
            { rank: 'wild', copies: 4 }
        ])
        expect(deck.cards).toHaveLength(18)
        expect(deck.card('red-0').copy).toBe(1)
        expect(deck.card('wild-4').copy).toBe(4)
    })
})
