// @vitest-environment node
import { Good, Land, SCENARIOS, layoutOf } from '@tabletop/roads-and-boats'
import { describe, expect, it } from 'vitest'
import { middleOf } from '$lib/map/anatomy.js'
import { scenario } from '../../testing/scenarios.js'
import {
    bridgesBetween,
    riversOf,
    shoresOf,
    sidesOf,
    springOf,
    standpointOf,
    watersBetween,
    type Shore
} from './shores.js'

describe('the shores of a tile', () => {
    it('lie from west to east, as on the map', () => {
        const state = scenario('movement')
        const land = state.land()
        const forked = land.tiles.filter(({ id }) => shoresOf(state, land, id).length > 1)
        expect(forked.length).toBeGreaterThan(5)
        for (const { id } of forked) {
            const across = shoresOf(state, land, id).map(({ place }) => middleOf(land, place).x)
            expect(across).toEqual(across.toSorted((a, b) => a - b))
        }
    })

    it('stay apart where a bridge joins them, each with its own goods', () => {
        const state = scenario('movement')
        const land = state.land()
        const [one, other] = land.banks('0,4')
        state.ground[one] = [{ good: Good.Clay, count: 2 }]
        state.ground[other] = [{ good: Good.Stone, count: 1 }]
        const shores = shoresOf(state, land, '0,4')
        const goods = shores.map(({ place, piles }) => [place, piles.map(({ good }) => good)])
        expect(new Map(goods.map(([place, piles]) => [place, piles]))).toEqual(
            new Map([
                [one, [Good.Clay]],
                [other, [Good.Stone]]
            ])
        )
        expect(bridgesBetween(state, land, sidesOf(shores))).toEqual(['course'])
        state.bridges = []
        expect(bridgesBetween(state, land, sidesOf(shores))).toEqual([])
    })

    it('are crossed where their bridges stand on a forked river', () => {
        const state = scenario('movement')
        const land = state.land()
        const { west, east, arm } = sidesOf(shoresOf(state, land, '1,2'))
        const [parted, across] = arm === 'west' ? [west, east] : [east, west]
        const crossed = (one: Shore, other: Shore) => {
            const site = land
                .bridgeSites('1,2')
                .find(({ banks }) => [one, other].every(({ place }) => banks.includes(place)))
            state.bridges = site ? [site.id] : []
            return bridgesBetween(state, land, { west, east })
        }
        expect(crossed(parted[0], across[0])).toEqual(['above'])
        expect(crossed(parted[1], across[0])).toEqual(['below'])
        expect(crossed(parted[0], parted[1])).toEqual(['arm'])
    })

    it('know where a river that rises on the tile leaves it', () => {
        const outlets = SCENARIOS.flatMap((map) => {
            const land = new Land(layoutOf(map).tiles, { irrigated: false, flooded: false })
            return land.tiles.flatMap(({ id }) => {
                const rivers = riversOf(land, id)
                const spring = springOf(land, id)
                expect(spring !== undefined).toBe(rivers.some(({ sides }) => sides.length === 1))
                return spring ? [`${spring.isWest} ${spring.leaves}`] : []
            })
        })
        expect(new Set(outlets).size).toBe(4)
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

    it('show each of two rivers once, seen from any of the three banks', () => {
        const state = scenario('movement')
        const seen = SCENARIOS.flatMap((map) => {
            const land = new Land(layoutOf(map).tiles, { irrigated: false, flooded: false })
            const parted = land.tiles.filter(({ id }) => riversOf(land, id).length === 2)
            return parted.map(({ id }) => {
                const shores = shoresOf(state, land, id)
                expect(shores).toHaveLength(3)
                const rivers = riversOf(land, id).map((river) => river.id)
                for (const [index, own] of shores.entries()) {
                    const { across, behind } = standpointOf(state, land, id, own)
                    expect(behind !== undefined).toBe(index === 1)
                    const further = watersBetween(land, id, across.shores).flat()
                    const drawn = [...across.waters, ...further, ...(behind?.waters ?? [])]
                    expect(drawn.toSorted()).toEqual(rivers.toSorted())
                    const others = [...across.shores, ...(behind?.shores ?? [])]
                    expect(others.map(({ place }) => place).toSorted()).toEqual(
                        shores
                            .filter((shore) => shore !== own)
                            .map(({ place }) => place)
                            .toSorted()
                    )
                }
                return id
            })
        })
        expect(seen).toHaveLength(3)
    })

    it('have every river of the tile between them, each once', () => {
        const state = scenario('movement')
        const counts = SCENARIOS.flatMap((map) => {
            const land = new Land(layoutOf(map).tiles, { irrigated: false, flooded: false })
            return land.tiles.flatMap(({ id }) => {
                const shores = shoresOf(state, land, id)
                if (shores.length < 2) return []
                const between = watersBetween(land, id, shores)
                expect(between).toHaveLength(shores.length - 1)
                expect(between.flat().toSorted()).toEqual(
                    land
                        .waters(id)
                        .map((water) => water.id)
                        .toSorted()
                )
                return [between.filter((waters) => waters.length > 0).length]
            })
        })
        expect(new Set(counts)).toEqual(new Set([1, 2]))
    })
})
