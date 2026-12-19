import { describe, expect, it } from 'vitest'
import { cardPoints, deckOf, TotalPoints } from './cards.js'
import { Rank, Suit } from './cards.js'
import { GameKind, Solos, type Solo } from './gameKinds.js'
import { beats, isTrump, ledSuit, NormalRanking, rankingOf, strength, Trump } from './ranking.js'

const ids = (withoutNines = false) => deckOf(withoutNines).map((card) => card.id)

describe('the pack', () => {
    it('has two of every card, worth 240 points, with or without nines', () => {
        expect(ids()).toHaveLength(48)
        expect(new Set(ids()).size).toBe(48)
        expect(ids(true)).toHaveLength(40)
        expect(cardPoints(ids())).toBe(TotalPoints)
        expect(cardPoints(ids(true))).toBe(TotalPoints)
    })
})

describe('the normal ranking (TSR 2.3.4)', () => {
    it('has 26 trumps in order', () => {
        const trumps = ids().filter((id) => isTrump(id) && id.endsWith('-1'))
        const faces = trumps
            .toSorted((a, b) => strength(b) - strength(a))
            .map((id) => id.slice(0, -2))
        expect(faces).toEqual([
            'hearts-10',
            'clubs-Q',
            'spades-Q',
            'hearts-Q',
            'diamonds-Q',
            'clubs-J',
            'spades-J',
            'hearts-J',
            'diamonds-J',
            'diamonds-A',
            'diamonds-10',
            'diamonds-K',
            'diamonds-9'
        ])
    })

    it('ranks plain suits ace, ten, king, nine', () => {
        expect(beats('clubs-A-1', 'clubs-10-1')).toBe(true)
        expect(beats('clubs-10-1', 'clubs-K-1')).toBe(true)
        expect(beats('clubs-K-1', 'clubs-9-1')).toBe(true)
        expect(beats('clubs-A-1', 'spades-9-1')).toBe(false)
        expect(beats('diamonds-9-1', 'clubs-A-1')).toBe(true)
    })

    it('counts trumps as a suit of their own', () => {
        expect(ledSuit('hearts-10-1')).toBe(Trump)
        expect(ledSuit('clubs-J-2')).toBe(Trump)
        expect(ledSuit('hearts-A-1')).toBe(Suit.Hearts)
    })
})

describe('the ranking in a solo (TSR 2.3.5 to 2.3.7)', () => {
    const trumpsOf = (solo: Solo) =>
        ids()
            .filter((id) => isTrump(id, rankingOf(solo)) && id.endsWith('-1'))
            .toSorted((a, b) => strength(b, rankingOf(solo)) - strength(a, rankingOf(solo)))
            .map((id) => id.slice(0, -2))

    it.each<[Solo, number]>([
        [GameKind.Queens, 8],
        [GameKind.Jacks, 8],
        [GameKind.Clubs, 26],
        [GameKind.Spades, 26],
        [GameKind.Hearts, 24],
        [GameKind.Diamonds, 26],
        [GameKind.Fleischlos, 0]
    ])('of %s has %i trumps', (solo, count) => {
        expect(trumpsOf(solo)).toHaveLength(count / 2)
        expect(Solos).toContain(solo)
    })

    it('puts the chosen suit in place of diamonds', () => {
        expect(trumpsOf(GameKind.Spades).slice(-5)).toEqual([
            'diamonds-J',
            'spades-A',
            'spades-10',
            'spades-K',
            'spades-9'
        ])
        expect(trumpsOf(GameKind.Hearts)[0]).toBe('hearts-10')
        expect(trumpsOf(GameKind.Hearts).slice(-3)).toEqual(['hearts-A', 'hearts-K', 'hearts-9'])
    })

    it('ranks the other court cards within their suits', () => {
        const queens = rankingOf(GameKind.Queens)
        expect(trumpsOf(GameKind.Queens)).toEqual(['clubs-Q', 'spades-Q', 'hearts-Q', 'diamonds-Q'])
        expect(ledSuit('hearts-10-1', queens)).toBe(Suit.Hearts)
        expect(beats('hearts-A-1', 'hearts-10-1', queens)).toBe(true)
        expect(beats('clubs-J-1', 'clubs-9-1', queens)).toBe(true)
        expect(beats('clubs-K-1', 'clubs-J-1', queens)).toBe(true)
        const none = rankingOf(GameKind.Fleischlos)
        expect(beats('clubs-K-1', 'clubs-Q-1', none)).toBe(true)
        expect(beats('clubs-Q-1', 'clubs-J-1', none)).toBe(true)
    })
})

describe('Schweine and Hyperschweine', () => {
    const pigs = { schweine: true, hyperschweine: true }

    it('rank above the Dullen, the Hyperschweine highest', () => {
        const [first, second, third] = rankingOf(GameKind.Normal, pigs).trumps
        expect([first, second, third]).toEqual([
            { suit: Suit.Diamonds, rank: Rank.Nine },
            { suit: Suit.Diamonds, rank: Rank.Ace },
            { suit: Suit.Hearts, rank: Rank.Ten }
        ])
        expect(rankingOf(GameKind.Normal, pigs).trumps).toHaveLength(NormalRanking.trumps.length)
    })

    it('are the Kings of Diamonds without nines', () => {
        expect(rankingOf(GameKind.Normal, pigs, true).trumps[0]).toEqual({
            suit: Suit.Diamonds,
            rank: Rank.King
        })
    })
})
