// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ActionType, Good, Phase } from '@tabletop/roads-and-boats'
import { hands, movedTogether, type Step } from '../../testing/playedTogether.js'
import { undoReach } from './undoReach.js'

const MINT = '1,4/0'
const PASTURE = '2,7/0'

function reachAfter(...steps: Step[]) {
    const { table, actions } = movedTogether(steps)
    return undoReach(table, actions, 'ann').map(({ id }) => id)
}

const unload = (good: Good) => hands('ann:10', 'ann:10', MINT, good)
const elsewhere = hands('cleo:11', PASTURE, 'cleo:11', Good.Goose)
const doneMoving = { type: ActionType.EndPhase, playerId: 'ann', phase: Phase.Movement }

describe('how far Undo reaches while others play', () => {
    it('is all the way when nobody built on what the player did', () => {
        expect(reachAfter(unload(Good.Fuel), elsewhere, unload(Good.Gold))).toEqual([
            'step 0',
            'step 1',
            'step 2'
        ])
    })

    it('ends where somebody took what the player had put down', () => {
        const taken = hands('cleo:6', MINT, 'cleo:6', Good.Fuel)
        expect(reachAfter(unload(Good.Fuel), doneMoving, taken, taken)).toEqual([
            'step 2',
            'step 3'
        ])
    })

    it('is found among many, the last that is refused', () => {
        const taken = hands('cleo:6', MINT, 'cleo:6', Good.Fuel)
        const donkey = (good: Good, count: number) =>
            Array.from({ length: count }, (_, index) =>
                index % 2 === 0
                    ? hands('ann:7', 'ann:7', '0,4/0', good)
                    : hands('ann:7', '0,4/0', 'ann:7', good)
            )
        const early = donkey(Good.Boards, 5)
        const reach = reachAfter(...early, unload(Good.Fuel), doneMoving, elsewhere, taken, taken)
        expect(reach).toEqual(['step 7', 'step 8', 'step 9'])
    })

    const cleoStops = { type: ActionType.EndPhase, playerId: 'cleo', phase: Phase.Movement }

    it('ends where somebody was done because the player was', () => {
        expect(reachAfter(unload(Good.Fuel), doneMoving, cleoStops)).toEqual(['step 2'])
    })

    it('goes on where somebody was done without waiting for the player', () => {
        expect(reachAfter(unload(Good.Fuel), cleoStops, unload(Good.Gold))).toHaveLength(3)
    })

    it('is everything while nobody else has done anything', () => {
        expect(reachAfter(unload(Good.Fuel), unload(Good.Gold))).toHaveLength(2)
    })
})
