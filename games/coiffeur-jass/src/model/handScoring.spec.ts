import { describe, expect, it } from 'vitest'
import { HandOutcome, scoreHand, type Pile } from './handScoring.js'

function piles(...entries: [number, number][]): Pile[] {
    return entries.map(([tricks, points], index) => ({
        playerId: `p${index}`,
        tricks,
        points,
        pointCards: [],
        lastTrick: false
    }))
}

function awards(score: ReturnType<typeof scoreHand>) {
    return score.players.map((player) => [player.sticks, player.potatoes])
}

describe('scoring a hand', () => {
    it('writes the declarer’s points and pays nothing', () => {
        const score = scoreHand(piles([4, 61], [5, 70], [3, 26]), 'p1', 12)
        expect(score.outcome).toBe(HandOutcome.Made)
        expect(score.written).toBe(70)
        expect(awards(score)).toEqual([
            [0, 0],
            [0, 0],
            [0, 0]
        ])
    })

    it('writes 257 for every trick, with 2 sticks and a potato to each other player', () => {
        const score = scoreHand(piles([0, 0], [0, 0], [12, 157]), 'p2', 12)
        expect(score.outcome).toBe(HandOutcome.Match)
        expect(score.written).toBe(257)
        expect(awards(score)).toEqual([
            [0, 1],
            [0, 1],
            [2, 0]
        ])
    })

    it('writes 0 for no trick, with 2 potatoes and a stick to each other player', () => {
        const score = scoreHand(piles([0, 0], [6, 80], [6, 77]), 'p0', 12)
        expect(score.outcome).toBe(HandOutcome.NoTricks)
        expect(score.written).toBe(0)
        expect(awards(score)).toEqual([
            [0, 2],
            [1, 0],
            [1, 0]
        ])
    })

    it('needs every trick for a match, not every point', () => {
        const score = scoreHand(piles([11, 157], [1, 0], [0, 0]), 'p0', 12)
        expect(score.outcome).toBe(HandOutcome.Made)
        expect(score.written).toBe(157)
    })
})
