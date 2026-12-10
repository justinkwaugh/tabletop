import { describe, expect, it } from 'vitest'
import { Direction, Suit } from '../components/cards.js'
import { legalPlays, trickWinner, type TrickPlay } from './tricks.js'

function trick(...cardIds: string[]): TrickPlay[] {
    return cardIds.map((cardId, index) => ({ playerId: `p${index}`, cardId }))
}

describe('which cards may be played', () => {
    it('lets the leader play anything', () => {
        expect(legalPlays(['acorns-A', 'roses-6'], [], Direction.Obenabe)).toEqual([
            'acorns-A',
            'roses-6'
        ])
    })

    it('makes a player follow suit without trumps, and lets them play anything when void', () => {
        expect(legalPlays(['acorns-6', 'roses-A'], trick('acorns-A'), Direction.Undenufe)).toEqual([
            'acorns-6'
        ])
        expect(legalPlays(['bells-6', 'roses-A'], trick('acorns-A'), Direction.Obenabe)).toEqual([
            'bells-6',
            'roses-A'
        ])
    })

    it('lets a player who can follow trump instead, but only higher than the trumps in the trick', () => {
        const hand = ['acorns-6', 'bells-7', 'bells-A']
        expect(legalPlays(hand, trick('acorns-A'), Suit.Bells)).toEqual(hand)
        expect(legalPlays(hand, trick('acorns-A', 'bells-K'), Suit.Bells)).toEqual([
            'acorns-6',
            'bells-A'
        ])
    })

    it('stops a player without the suit led from undertrumping', () => {
        const hand = ['bells-7', 'bells-A', 'roses-6']
        expect(legalPlays(hand, trick('acorns-A', 'bells-K'), Suit.Bells)).toEqual([
            'bells-A',
            'roses-6'
        ])
    })

    it('lets a player with nothing but trumps undertrump', () => {
        const hand = ['bells-7', 'bells-8']
        expect(legalPlays(hand, trick('acorns-A', 'bells-K'), Suit.Bells)).toEqual(hand)
    })

    it('makes a player follow a trump lead', () => {
        expect(legalPlays(['bells-7', 'bells-U', 'roses-6'], trick('bells-A'), Suit.Bells)).toEqual(
            ['bells-7', 'bells-U']
        )
    })

    it('never forces the Puur', () => {
        expect(legalPlays(['bells-U', 'roses-6'], trick('bells-A'), Suit.Bells)).toEqual([
            'bells-U',
            'roses-6'
        ])
    })
})

describe('who wins a trick', () => {
    it('is the highest card of the suit led in Obenabe', () => {
        expect(trickWinner(trick('acorns-K', 'acorns-A', 'roses-A'), Direction.Obenabe)).toBe('p1')
    })

    it('is the lowest card of the suit led in Undenufe', () => {
        expect(trickWinner(trick('acorns-K', 'acorns-A', 'roses-6'), Direction.Undenufe)).toBe('p0')
        expect(trickWinner(trick('acorns-K', 'acorns-6', 'acorns-7'), Direction.Undenufe)).toBe(
            'p1'
        )
    })

    it('is the highest trump', () => {
        expect(trickWinner(trick('acorns-A', 'bells-6', 'acorns-K'), Suit.Bells)).toBe('p1')
        expect(trickWinner(trick('acorns-A', 'bells-A', 'bells-9'), Suit.Bells)).toBe('p2')
        expect(trickWinner(trick('bells-A', 'bells-U', 'bells-9'), Suit.Bells)).toBe('p1')
    })
})
