import { assertExists } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { SCENARIOS, findScenario, layoutOf } from '../maps/catalog.js'
import { tilesOf, type Scenario } from '../maps/scenario.js'
import { Terrain } from '../components/terrain.js'
import { Land, landOf, tileOf } from './land.js'
import { SIDES, acrossSide, oppositeSide } from './tiles.js'

const DRY = { irrigated: false, flooded: false }

function landWith(...rows: Scenario['rows']): Land {
    return new Land(tilesOf({ rows }), DRY)
}

describe('the banks of a tile', () => {
    it('has one on a tile without a river, and on a spring', () => {
        const land = landWith([0, 'p m1'])
        expect(land.banks('0,0')).toEqual(['0,0/0'])
        expect(land.banks('1,0')).toEqual(['1,0/0'])
        expect(land.waters('1,0')[0].banks).toEqual(['1,0/0'])
    })

    it('has two along a river, and three at a junction', () => {
        const land = landWith([0, 'p03 p135'])
        expect(land.banks('0,0')).toHaveLength(2)
        expect(land.banks('1,0')).toHaveLength(3)
        expect(land.bridgeSites('0,0')).toHaveLength(1)
        expect(land.bridgeSites('1,0')).toHaveLength(3)
    })

    it('has three where two rivers run past each other', () => {
        const land = landWith([0, 'w01/34'])
        expect(land.banks('0,0')).toHaveLength(3)
        expect(land.waters('0,0')).toHaveLength(2)
    })
})

describe('the lanes between tiles', () => {
    it('has one over a plain side and two over a side a river crosses', () => {
        const land = landWith([0, 'p0 p3 p'])
        expect(land.lanes('0,0').map(({ id }) => id)).toEqual(['0,0:0.0', '0,0:0.1'])
        expect(land.lanes('2,0').map(({ id }) => id)).toEqual(['1,0:0'])
    })

    it('follows a river along its bank', () => {
        const land = landWith([0, 'p03 p03'])
        const [north, south] = land.lanes('0,0')
        expect(north.from).not.toBe(south.from)
        const back = land.lanes('1,0')
        for (const lane of [north, south]) {
            const same = back.find(({ id }) => id === lane.id)
            expect(same).toMatchObject({ from: lane.to, to: lane.from })
        }
    })

    it('crosses the moat of each city by a bridge', () => {
        const land = landWith([0, 'c c'])
        expect(land.lanes('0,0')[0].bridges).toEqual(['0,0/m0', '1,0/m3'])
    })
})

describe('the published maps', () => {
    it.each(SCENARIOS.map((scenario) => [scenario.name, scenario] as const))(
        'joins its tiles both ways on %s',
        (_name, scenario) => {
            const tiles = tilesOf(scenario)
            const land = new Land(tiles, DRY)
            expect(new Set(tiles.map(({ id }) => id)).size).toBe(tiles.length)
            for (const { id } of tiles) {
                for (const lane of land.lanes(id)) {
                    const back = land.lanes(tileOf(lane.to)).find((other) => other.id === lane.id)
                    expect(back).toMatchObject({ from: lane.to, to: lane.from })
                }
            }
        }
    )

    it.each(SCENARIOS.map((scenario) => [scenario.name, scenario] as const))(
        'leaves no river without a mouth on %s',
        (_name, scenario) => {
            const land = new Land(tilesOf(scenario), DRY)
            for (const { id, rivers = [] } of land.tiles) {
                for (const side of rivers.flat()) {
                    const across = acrossSide(id, side)
                    // Two rivers of Finland run off the map.
                    if (scenario.id === 'finland' && !land.has(across)) continue
                    expect(land.has(across), `${id} side ${side}`).toBe(true)
                    const { terrain } = land.tile(across)
                    const wet = [Terrain.Sea, Terrain.Polder, Terrain.City].includes(terrain)
                    const meets = land.riverAcross(across, oppositeSide(side)) !== undefined
                    expect(wet || meets, `${id} side ${side}`).toBe(true)
                }
            }
        }
    )

    it('names every home and rail on the map', () => {
        for (const scenario of SCENARIOS) {
            const land = new Land(tilesOf(scenario), DRY)
            const { homes, rails = [] } = scenario
            for (const rail of rails) expect(() => land.stretch(rail), scenario.name).not.toThrow()
            if (homes && 'groups' in homes) {
                expect(homes.groups.length, scenario.name).toBeGreaterThanOrEqual(scenario.players)
                for (const id of homes.groups.flat()) {
                    expect(land.has(id) && land.isDry(id), `${scenario.name} ${id}`).toBe(true)
                }
            }
        }
    })

    it('numbers its sides the same way round', () => {
        for (const side of SIDES)
            expect(acrossSide(acrossSide('0,0', side), oppositeSide(side))).toBe('0,0')
    })
})

describe('Aral', () => {
    const scenario = findScenario('aral')
    assertExists(scenario, 'Aral is a map')
    const { tiles } = layoutOf(scenario)
    const before = landOf(tiles, DRY, scenario.irrigation)
    const after = landOf(tiles, { ...DRY, irrigated: true }, scenario.irrigation)

    it('dries up when the deserts turn green, but for the mouth of its rivers', () => {
        expect(before.isSea('2,2')).toBe(true)
        expect(after.terrain('2,2')).toBe(Terrain.Desert)
        expect(after.terrain('0,3')).toBe(Terrain.Pasture)
        expect(after.isSea('1,5')).toBe(true)
    })

    it('keeps its coast and its oil', () => {
        expect(after.isShore('0,2')).toBe(before.isShore('0,2'))
        expect(after.tile('2,2').terrain).toBe(Terrain.Sea)
    })
})
