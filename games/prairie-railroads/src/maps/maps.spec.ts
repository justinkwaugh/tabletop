import { describe, expect, it } from 'vitest'
import { INITIAL_OFFERING } from '../model/railroads.js'
import { fixtureMap } from '../testing/state.js'
import { PRAIRIE_MAP } from './maps.js'
import { CityKind } from './types.js'

describe.each([
    ['the board the engine plays on', PRAIRIE_MAP],
    ['the specs’ invented board', fixtureMap]
])('%s', (_, map) => {
    const cityIds = new Set(map.cities.map((city) => city.id))
    const linkIds = new Set(map.links.map((trackLink) => trackLink.id))

    it('gives every city, segment and box a distinct id', () => {
        expect(cityIds.size).toBe(map.cities.length)
        expect(linkIds.size).toBe(map.links.length)
        expect(new Set(map.westernBuildBoxes.map((box) => box.id)).size).toBe(
            map.westernBuildBoxes.length
        )
    })

    it('joins two of its cities with every segment, each arrow leaving one of them', () => {
        for (const trackLink of map.links) {
            expect(trackLink.ends.every((end) => cityIds.has(end))).toBe(true)
            expect(trackLink.ends[0]).not.toBe(trackLink.ends[1])
            if (trackLink.oneWayFrom !== undefined) {
                expect(trackLink.ends).toContain(trackLink.oneWayFrom)
            }
        }
    })

    it('gives start cities no income, keeps a hub at its income and grows every other city above its base', () => {
        for (const city of map.cities) {
            if (city.kind === CityKind.Start) {
                expect([city.baseIncome, city.grownIncome]).toEqual([0, 0])
            } else if (city.kind === CityKind.Hub) {
                expect(city.grownIncome).toBe(city.baseIncome)
            } else {
                expect(city.grownIncome).toBeGreaterThan(city.baseIncome)
            }
        }
    })

    it('names only its own cities on the growth chart, with rolls of two dice', () => {
        for (const row of map.growthChart) {
            expect(cityIds.has(row.primaryId) && cityIds.has(row.secondaryId)).toBe(true)
            expect(
                [Math.floor(row.roll / 10), row.roll % 10].every((die) => die >= 1 && die <= 6)
            ).toBe(true)
        }
    })

    it('has one growth chart row for every roll of two dice', () => {
        const rolls = [1, 2, 3, 4, 5, 6].flatMap((tens) =>
            [1, 2, 3, 4, 5, 6].map((units) => tens * 10 + units)
        )
        expect(map.growthChart.map((row) => row.roll).sort((a, b) => a - b)).toEqual(rolls)
        expect(rolls.map((roll) => map.growthRow(roll).roll)).toEqual(rolls)
    })

    it('puts each Western Build box beside one of its segments', () => {
        expect(map.westernBuildBoxes.every((box) => linkIds.has(box.linkId))).toBe(true)
    })

    it('gives every railroad a free first build from its own cities', () => {
        for (const railroadId of INITIAL_OFFERING) {
            const build = map.freeFirstBuild(railroadId)
            expect(build.originIds.length).toBeGreaterThan(0)
            expect(
                [...build.originIds, ...(build.destinationIds ?? [])].every((id) => cityIds.has(id))
            ).toBe(true)
        }
    })
})
