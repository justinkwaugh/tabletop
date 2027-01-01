import { describe, expect, it } from 'vitest'
import { Goal } from '@tabletop/koenigrufen'
import { trickGain } from './trickGain.js'

const trick = (cardIds: string[]) => ({
    plays: cardIds.map((cardId, index) => ({ playerId: `p${index}`, cardId })),
    winnerId: 'p0'
})
const rich = trick(['hearts-K', 'hearts-Q', 'trump-21', 'trump-5'])
const poor = trick(['trump-5', 'trump-6', 'trump-7', 'trump-8'])

describe('what a won trick gains', () => {
    it.each([Goal.TakePoints, Goal.AvoidPoints])('is its card points under %s', (goal) => {
        expect(trickGain(rich, goal)).toBe(12)
        expect(trickGain(poor, goal)).toBe(1)
    })

    it('is one trick where tricks decide the contract', () => {
        expect(trickGain(rich, Goal.TakeTricks)).toBe(1)
    })
})
