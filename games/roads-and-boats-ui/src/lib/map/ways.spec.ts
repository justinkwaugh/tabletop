import { SIDES, SCENARIOS, landOf, tileOf, tilesOf, type Land } from '@tabletop/roads-and-boats'
import { describe, expect, it } from 'vitest'
import { distance, sideMiddle, tileCenter, add } from './geometry.js'
import { railPoints } from './ways.js'

const DRY = { irrigated: false, flooded: false }

function mapNamed(id: string): { land: Land; rails: readonly string[] } {
    const scenario = SCENARIOS.find((candidate) => candidate.id === id)
    if (!scenario) throw Error(`No map ${id}`)
    return { land: landOf(tilesOf(scenario), DRY), rails: scenario.rails ?? [] }
}

describe('the rails as they are drawn', () => {
    it('runs from a station to every sea beside it where the track is printed on one tile', () => {
        const { land, rails } = mapNamed('sandbank')
        const [station] = rails
        const tracks = railPoints(land, station)
        const seas = SIDES.filter((side) => {
            const neighbor = land.neighbor(tileOf(station), side)
            return neighbor !== undefined && land.isSea(neighbor)
        })
        expect(tracks).toHaveLength(seas.length)
        for (const [index, side] of seas.entries()) {
            const shore = add(tileCenter(tileOf(station)), sideMiddle(side))
            expect(distance(tracks[index][1], shore)).toBeLessThan(1)
        }
    })

    it('joins two tiles in one line elsewhere', () => {
        for (const { id, rails = [] } of SCENARIOS) {
            const { land } = mapNamed(id)
            for (const rail of rails.filter((one) => land.stretch(one).length === 2)) {
                const [line, ...others] = railPoints(land, rail)
                const [from, to] = land.stretch(rail).map((place) => tileCenter(tileOf(place)))
                expect(others).toEqual([])
                expect(distance(line[0], from)).toBeLessThan(distance(line[0], to))
                expect(distance(line.at(-1) ?? from, to)).toBeLessThan(distance(line[0], to))
            }
        }
    })
})
