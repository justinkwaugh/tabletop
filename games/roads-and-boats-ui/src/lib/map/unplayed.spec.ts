// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ActionType, Good, tileOf } from '@tabletop/roads-and-boats'
import { played, scenario } from '../../testing/scenarios.js'
import { arrange } from './arrangement.js'
import { unplayedIn, unplayedSpots } from './unplayed.js'

const DONKEY = 'ann:7'

describe('what stands on the map only as planned', () => {
    it('is nothing without a difference', () => {
        const state = scenario('movement')
        const unplayed = unplayedIn(state, scenario('movement'), 'ann')
        expect(unplayedSpots(unplayed, arrange(state, state.land()).standing, state)).toEqual([])
    })

    it('is a transporter that went elsewhere or carries something else', () => {
        for (const move of [
            { type: ActionType.Move, transporterId: DONKEY, path: [{ place: '1,4/0' }], geese: 0 },
            {
                type: ActionType.MoveGoods,
                transporterId: DONKEY,
                from: DONKEY,
                to: '0,4/0',
                goods: [{ good: Good.Boards, count: 1 }]
            }
        ]) {
            const { before, after } = played('movement', 'ann', move)
            const unplayed = unplayedIn(after, before, 'ann')
            expect([...unplayed.transporterIds]).toEqual([DONKEY])
            expect(
                unplayedSpots(unplayed, arrange(after, after.land()).standing, after)
            ).toHaveLength(1)
        }
    })

    it('is a factory that has worked', () => {
        const { before, after } = played('production', 'ann', {
            type: ActionType.Produce,
            buildingId: '0,4#0',
            good: Good.Boards,
            payment: [{ from: '0,4/0', goods: [{ good: Good.Trunks, count: 1 }] }],
            to: '0,4/0'
        })
        const unplayed = unplayedIn(after, before, 'ann')
        expect([...unplayed.buildingIds]).toEqual(['0,4#0'])
        expect([...unplayed.transporterIds]).toEqual([])
    })

    it('is a factory of somebody else only where the player stands', () => {
        const state = scenario('production')
        const worked = scenario('production')
        for (const building of worked.buildings) building.batchesMade += 1
        const own = new Set(state.transportersOf('ann').map(({ place }) => tileOf(place)))
        const beside = state.buildings
            .filter(({ place }) => own.has(tileOf(place)))
            .map(({ id }) => id)
        const { buildingIds } = unplayedIn(worked, state, 'ann')
        expect([...buildingIds].toSorted()).toEqual(beside.toSorted())
        expect(beside.length).toBeGreaterThan(0)
        expect(beside.length).toBeLessThan(state.buildings.length)
    })

    it('is a road that is not there yet', () => {
        const state = scenario('movement')
        const roads = state.roads.slice(1)
        const unplayed = unplayedIn(state, Object.assign(scenario('movement'), { roads }), 'ann')
        expect(unplayed.lanes).toEqual([state.roads[0]])
        const [spot, ...others] = unplayedSpots(unplayed, [], state)
        expect(spot.key).toBe(state.roads[0])
        expect(others).toEqual([])
    })
})
