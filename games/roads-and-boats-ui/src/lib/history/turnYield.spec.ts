// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ActionType, BuildingType, Good, Phase } from '@tabletop/roads-and-boats'
import { recordedAction } from '../../testing/actions.js'
import { turnYield } from './turnYield.js'

const run = (place: string, good: Good, count: number) => ({
    buildingId: place,
    type: BuildingType.Woodcutter,
    place,
    goods: [{ good, count }]
})
const start = recordedAction(ActionType.StartTurn, undefined, {
    metadata: {
        turn: 3,
        fired: [],
        output: [run('0,0/0', Good.Trunks, 1)],
        unattended: [run('0,0/0', Good.Trunks, 2)],
        bred: ['1,0'],
        wasted: []
    }
})
const endPhase = (playerId: string) =>
    recordedAction(ActionType.EndPhase, playerId, { phase: Phase.Production })

describe('what the land made as the turn began', () => {
    it('is told for every pile, geese by their tile', () => {
        const made = turnYield([start], 'ann')
        expect(made?.('0,0/0', Good.Trunks)).toBe(3)
        expect(made?.('0,0/0', Good.Boards)).toBe(0)
        expect(made?.('1,0/1', Good.Goose)).toBe(1)
        expect(made?.('0,0/0', Good.Goose)).toBe(0)
    })

    it('is told until the player does something, whatever others do', () => {
        expect(turnYield([start, endPhase('ben')], 'ann')).toBeDefined()
        expect(turnYield([start, endPhase('ann')], 'ann')).toBeUndefined()
        expect(turnYield([start, endPhase('ben')], undefined)).toBeUndefined()
    })

    it('goes on after what the game does itself', () => {
        const skipped = recordedAction(ActionType.SkipPhase, undefined, { playerId: 'ann' })
        expect(turnYield([start, skipped], 'ann')).toBeDefined()
    })

    it('is not told before the first turn', () => {
        expect(turnYield([], 'ann')).toBeUndefined()
        expect(turnYield([endPhase('ann')], 'ann')).toBeUndefined()
    })
})
