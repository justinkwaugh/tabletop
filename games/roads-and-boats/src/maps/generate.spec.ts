import { Prng } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { Terrain } from '../components/terrain.js'
import { Land, tileOf } from '../model/land.js'
import { MAP_FEATURES } from './features.js'
import { MapSize, generateMap } from './generate.js'

const SEEDS = Array.from({ length: 12 }, (_, seed) => seed + 1)

function generated(seed: number) {
    const players = 1 + (seed % 6)
    const plan = { size: MapSize.Medium, features: MAP_FEATURES }
    const layout = generateMap(players, plan, new Prng({ seed, invocations: 0 }))
    return { ...layout, land: new Land(layout.tiles, { irrigated: false, flooded: true }) }
}

describe('a random map with everything of &Cetera', () => {
    it('has polders on the coast that block no river', () => {
        for (const { tiles, land } of SEEDS.map(generated)) {
            const polders = tiles.filter(({ terrain }) => terrain === Terrain.Polder)
            expect(polders.length).toBeGreaterThan(0)
            for (const { id } of polders) {
                const near = land.neighbors(id).map((neighbor) => land.tile(neighbor))
                expect(near.some(({ terrain }) => terrain !== Terrain.Sea)).toBe(true)
                expect(near.every(({ rivers }) => rivers === undefined)).toBe(true)
            }
        }
    })

    it('has cities that stand apart', () => {
        for (const { tiles, land } of SEEDS.map(generated)) {
            const cities = tiles.filter(({ terrain }) => terrain === Terrain.City)
            expect(cities.length).toBeGreaterThan(0)
            for (const { id } of cities) {
                const near = land.neighbors(id).map((neighbor) => land.terrain(neighbor))
                expect(near).not.toContain(Terrain.City)
            }
        }
    })

    it('has one railway over dry land', () => {
        for (const { rails, land } of SEEDS.map(generated)) {
            expect(rails.length).toBeGreaterThan(2)
            const lanes = rails.map((rail) => land.lane(rail))
            for (const [index, { from, to }] of lanes.entries()) {
                expect(land.isDry(tileOf(from)) && land.isDry(tileOf(to))).toBe(true)
                const next = lanes[index + 1]
                if (next)
                    expect([from, to]).toEqual(expect.arrayContaining(sharedEnd(next, [from, to])))
            }
        }
    })
})

function sharedEnd({ from, to }: { from: string; to: string }, ends: string[]): string[] {
    const shared = [from, to].filter((place) => ends.includes(place))
    expect(shared).toHaveLength(1)
    return shared
}
