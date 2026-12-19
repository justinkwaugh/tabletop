import { describe, expect, it } from 'vitest'
import { GameKind } from '../components/gameKinds.js'
import { rankingOf } from '../components/ranking.js'
import { legalPlays, winningPlay } from './tricks.js'

const plays = (...cardIds: string[]) =>
    cardIds.map((cardId, index) => ({ playerId: `p${index}`, cardId }))

const winner = (cardIds: string[], secondDulleWins = true) =>
    winningPlay(plays(...cardIds), { secondDulleWins }).playerId

describe('following', () => {
    const hand = ['hearts-10-1', 'clubs-Q-1', 'hearts-A-1', 'spades-9-1']

    it('lets the leader play anything', () => {
        expect(legalPlays(hand, [])).toEqual(hand)
    })

    it('makes a player follow the suit led, whose trumps are not of it', () => {
        expect(legalPlays(hand, plays('hearts-K-1'))).toEqual(['hearts-A-1'])
        expect(legalPlays(hand, plays('clubs-A-1'))).toEqual(hand)
    })

    it('makes a player follow trumps', () => {
        expect(legalPlays(hand, plays('diamonds-9-1'))).toEqual(['hearts-10-1', 'clubs-Q-1'])
    })
})

describe('winning a trick', () => {
    it('goes to the highest card of the suit led when no trump is played', () => {
        expect(winner(['clubs-K-1', 'spades-A-1', 'clubs-10-1', 'clubs-9-1'])).toBe('p2')
    })

    it('goes to the highest trump', () => {
        expect(winner(['clubs-A-1', 'diamonds-9-1', 'clubs-A-2', 'diamonds-A-1'])).toBe('p3')
    })

    it('goes to the first of two equal cards', () => {
        expect(winner(['clubs-A-1', 'clubs-A-2', 'clubs-9-1', 'clubs-9-2'])).toBe('p0')
        expect(winner(['clubs-Q-2', 'clubs-Q-1', 'clubs-9-1', 'clubs-9-2'])).toBe('p0')
    })

    it('goes to the second Dulle only when it is the one that wins', () => {
        const cards = ['hearts-10-1', 'clubs-Q-1', 'hearts-10-2', 'clubs-9-2']
        expect(winner(cards, true)).toBe('p2')
        expect(winner(cards, false)).toBe('p0')
    })

    it('goes to the first Dulle where Dullen are plain cards', () => {
        const ranking = rankingOf(GameKind.Queens)
        const trick = plays('hearts-10-1', 'hearts-10-2', 'hearts-9-1', 'clubs-A-1')
        expect(winningPlay(trick, { ranking, secondDulleWins: true }).playerId).toBe('p0')
    })
})
