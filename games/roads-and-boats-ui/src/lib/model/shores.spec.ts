// @vitest-environment node
import { Good, Land, SCENARIOS, layoutOf } from '@tabletop/roads-and-boats'
import { describe, expect, it } from 'vitest'
import { middleOf } from '$lib/map/anatomy.js'
import { scenario } from '../../testing/scenarios.js'
import { shoresOf, sidesOf } from './shores.js'

describe('the shores of a tile', () => {
    it('lie from west to east, as on the map', () => {
        const state = scenario('movement')
        const land = state.land()
        const forked = land.tiles.filter(({ id }) => shoresOf(state, land, id).length > 1)
        expect(forked.length).toBeGreaterThan(5)
        for (const { id } of forked) {
            const across = shoresOf(state, land, id).map(
                ({ places: [place] }) => middleOf(land, place).x
            )
            expect(across).toEqual(across.toSorted((a, b) => a - b))
        }
    })

    it('are one where a bridge joins two banks, with the goods of both', () => {
        const state = scenario('movement')
        const land = state.land()
        const [west, east] = land.banks('0,4')
        state.ground[west] = [{ good: Good.Clay, count: 2 }]
        state.ground[east] = [{ good: Good.Stone, count: 1 }]
        const shores = shoresOf(state, land, '0,4')
        expect(shores).toHaveLength(1)
        expect(shores[0].places.toSorted()).toEqual([west, east].toSorted())
        expect(shores[0].piles.map(({ good, count }) => [good, count]).toSorted()).toEqual([
            [Good.Clay, 2],
            [Good.Stone, 1]
        ])
    })

    it('lie on their own side of a forked river on every map, from north to south', () => {
        const state = scenario('movement')
        const arms = SCENARIOS.flatMap((map) => {
            const land = new Land(layoutOf(map).tiles, { irrigated: false, flooded: false })
            const forks = land.tiles.filter(({ id }) =>
                land.waters(id).some(({ banks }) => banks.length === 3)
            )
            return forks.map(({ id }) => {
                const { west, east, arm } = sidesOf(shoresOf(state, land, id))
                for (const { at } of west) expect(at.x).toBeLessThan(0)
                for (const { at } of east) expect(at.x).toBeGreaterThan(0)
                const parted = arm === 'west' ? west : east
                expect(parted).toHaveLength(2)
                expect(parted[0].at.y).toBeLessThan(parted[1].at.y)
                return arm
            })
        })
        expect(new Set(arms)).toEqual(new Set(['west', 'east']))
    })
})
