// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
    BUILDING_TYPES,
    BuildingType,
    GOODS_RECIPES,
    Good,
    MODULE_NAMES,
    Module,
    batchesPerTurn
} from '@tabletop/roads-and-boats'
import { scenario } from '../../testing/scenarios.js'
import { buildingGroups, mostGoodsPerTurn } from './buildingGroups.js'
import { rulesInPlay } from './rulesInPlay.js'

const namesIn = (name: string) => rulesInPlay(scenario(name)).map((extra) => extra.name)

describe('the buildings of the player aid', () => {
    it('are each in one group, with every module', () => {
        const listed = buildingGroups(Object.values(Module)).flatMap(({ types }) => types)
        expect(listed.toSorted()).toEqual([...BUILDING_TYPES].toSorted())
    })

    it('leave out those of modules that are not in play', () => {
        const [producers, factories, launches] = buildingGroups([])
        expect(producers.types).toContain(BuildingType.Mine)
        expect(factories.types).toContain(BuildingType.Sawmill)
        expect(factories.types).not.toContain(BuildingType.PowerPlant)
        expect(launches.types).toContain(BuildingType.WagonFactory)
        expect(launches.types).not.toContain(BuildingType.Airport)
    })

    it('make as much as the sentences about them say', () => {
        const groups = buildingGroups(Object.values(Module))
        const once = groups.filter(({ note }) => note === 'Each makes 1 a turn.')
        expect(once).toHaveLength(2)
        for (const type of once.flatMap(({ types }) => types)) expect(batchesPerTurn(type)).toBe(1)
        expect(batchesPerTurn(BuildingType.BusinessSchool)).toBe(1)
        expect(GOODS_RECIPES[BuildingType.BusinessSchool]).toEqual([
            {
                inputs: [{ goods: [Good.Gold], count: 1 }],
                output: { good: Good.Manager, count: 1 }
            }
        ])
    })

    it('make as many goods a turn as the printed aid says', () => {
        expect(mostGoodsPerTurn(BuildingType.Sawmill)).toBe(6)
        expect(mostGoodsPerTurn(BuildingType.Mint)).toBe(1)
        expect(mostGoodsPerTurn(BuildingType.Woodcutter)).toBeUndefined()
    })
})

describe('the rules in play', () => {
    it('are none in a game of the base box alone', () => {
        expect(namesIn('movement')).toEqual([])
    })

    it('are those of every module of the game', () => {
        expect(namesIn('every-module')).toEqual(
            expect.arrayContaining(Object.values(Module).map((module) => MODULE_NAMES[module]))
        )
    })

    it('are also those of the map', () => {
        expect(namesIn('take-the-train')).toContain('Trains')
        expect(namesIn('dried-up-sea')).toContain('The sea dries up')
        expect(namesIn('leave-the-pastures')).toContain('The land sinks')
    })
})
