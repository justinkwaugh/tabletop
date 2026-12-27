import { describe, expect, it } from 'vitest'
import { isListConfigOption, tableOptions, type GameConfig } from '@tabletop/common'
import { SCENARIOS, findScenario, scenariosFor } from '../maps/catalog.js'
import { MODULES, Module } from '../components/modules.js'
import { Table } from '../testing/table.js'
import { RANDOM_MAPS, RoadsAndBoatsConfigurator } from './gameConfig.js'

const { options } = new RoadsAndBoatsConfigurator()

function table(playerCounts: number[], config: GameConfig = {}) {
    const { offered, ...rest } = tableOptions(options, config, playerCounts)
    const maps = offered.filter(isListConfigOption).flatMap((option) => option.options)
    return { ...rest, optionIds: offered.map(({ id }) => id), maps: maps.map(({ value }) => value) }
}

const random = [...Object.keys(RANDOM_MAPS), 'random-scenario']

describe('the maps on offer', () => {
    it.each([
        [1, 13],
        [2, 17],
        [3, 15],
        [4, 11],
        [5, 6],
        [6, 4]
    ])(
        'at %i players are the %i designers’ maps for that many and the random ones',
        (count, own) => {
            const designed = table([count]).maps.filter((id) => !random.includes(id))
            expect(designed).toHaveLength(own)
            expect(designed.map((id) => findScenario(id)?.players)).toEqual(Array(own).fill(count))
            expect(table([count]).maps).toEqual([...random, ...designed])
        }
    )

    it('are the random ones where the table may start with several counts', () => {
        expect(table([3, 4]).maps).toEqual(random)
        const [threePlayerMap] = table([3]).maps.filter((id) => !random.includes(id))
        expect(table([3, 4], { map: threePlayerMap }).config.map).toBe('random-medium')
    })
})

it('offers Jumpstart where three or more may play', () => {
    const offered = [[1], [2], [3], [6], [2, 3]].filter((counts) =>
        table(counts).optionIds.includes('jumpstart')
    )
    expect(offered).toEqual([[3], [6], [2, 3]])
})

describe('the modules of a map', () => {
    it('are on in the form, and stay on when it requires them', () => {
        const finland = table([3], { map: 'finland', planes: false })
        expect(finland.config).toMatchObject({ planes: true, bombs: false })
        expect(finland.required).toEqual([{ optionId: 'planes', requiredBy: 'Finland' }])
        const archipelago = { map: 'archipelago', bombs: false }
        expect(table([2], archipelago).config).toMatchObject({ planes: true, bombs: false })
        expect(table([2], archipelago).required).toEqual([])
    })

    it.each(SCENARIOS.filter(({ requires }) => requires))(
        'are in the game on $name whatever was stored',
        ({ id, players, requires }) => {
            const off = Object.fromEntries(MODULES.map((module) => [module, false]))
            expect(new Table(players, 11, { ...off, map: id }).state.modules).toEqual(requires)
        }
    )

    it('may be refused when it only suggests them', () => {
        const refused = { map: 'beehive', trade: false }
        expect(new Table(6, 11, refused).state.modules).toEqual([])
    })
})

describe('a random scenario', () => {
    const COUNTS = [1, 2, 3, 4, 5, 6]

    it('does without the features of a new map', () => {
        const { optionIds } = table([3, 4], { map: 'random-scenario' })
        expect(optionIds).toEqual(['map', ...MODULES])
    })

    it.each(COUNTS)('is each of the maps for %i, with its modules and those chosen', (count) => {
        const drawn = new Set<string>()
        for (let seed = 0; seed < 150; seed += 1) {
            const { state } = new Table(count, seed, { map: 'random-scenario', art: true })
            const { requires = [], suggests = [] } = findScenario(state.map) ?? {}
            expect(new Set(state.modules)).toEqual(new Set([Module.Art, ...requires, ...suggests]))
            expect(state.layout).toBeUndefined()
            drawn.add(state.map)
        }
        expect([...drawn].toSorted()).toEqual(
            scenariosFor(count)
                .map(({ id }) => id)
                .toSorted()
        )
    })
})
