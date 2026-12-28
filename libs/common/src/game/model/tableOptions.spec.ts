import { describe, expect, it } from 'vitest'
import * as Type from 'typebox'
import { BaseConfigurator } from '../definition/gameConfigurator.js'
import {
    ConfigOptionType,
    type BooleanConfigOption,
    type GameConfig,
    type GameConfigOptions,
    type ListConfigOption
} from './gameConfig.js'
import { hostPicks, optionsInUse, tableOptions, unsuitedChoices } from './tableOptions.js'

const map: ListConfigOption = {
    id: 'map',
    type: ConfigOptionType.List,
    name: 'Map',
    description: '',
    default: 'random',
    options: [
        { name: 'Random', value: 'random' },
        { name: 'Egypt', value: 'egypt', playerCounts: [3] },
        { name: 'Rivers', value: 'rivers', playerCounts: [2, 3] }
    ]
}

const options: GameConfigOptions = [
    map,
    {
        id: 'neutral',
        type: ConfigOptionType.Boolean,
        name: 'Neutral pieces',
        description: '',
        default: true,
        playerCounts: [2]
    },
    {
        id: 'long',
        type: ConfigOptionType.Boolean,
        name: 'Long game',
        description: '',
        default: false
    }
]

function offeredAt(playerCounts: number[]) {
    return tableOptions(options, {}, playerCounts).offered.map((option) =>
        option.type === ConfigOptionType.List ? option.options.map(({ value }) => value) : option.id
    )
}

describe('tableOptions', () => {
    it.each([
        ['one count', [3], [['random', 'egypt', 'rivers'], 'long']],
        ['a choice for each of several counts', [2, 3], [['random', 'rivers'], 'neutral', 'long']],
        ['an option for one of several counts', [2, 4], [['random'], 'neutral', 'long']]
    ])('offers what suits %s', (_, playerCounts, offered) => {
        expect(offeredAt(playerCounts)).toEqual(offered)
    })

    it('sets what is not offered to its default and names the choice it dropped', () => {
        const chosen = { map: 'egypt', neutral: false, long: true }
        expect(tableOptions(options, chosen, [3, 4])).toMatchObject({
            config: { map: 'random', neutral: true, long: true },
            unsuited: [{ optionId: 'map', name: 'Egypt', playerCounts: [3] }]
        })
        expect(tableOptions(options, chosen, [3]).config.map).toBe('egypt')
        expect(chosen).toEqual({ map: 'egypt', neutral: false, long: true })
    })

    it('fills in what the host left alone', () => {
        expect(tableOptions(options, {}, [4]).config).toEqual({
            map: 'random',
            neutral: true,
            long: false
        })
    })

    it('refuses a title whose default does not suit the table', () => {
        expect(() => tableOptions([{ ...map, default: 'egypt' }], {}, [4])).toThrow('map')
    })
})

describe('unsuitedChoices', () => {
    it('ignores options that only fail to matter, and values the title does not know', () => {
        expect(unsuitedChoices(options, { neutral: false, map: 'atlantis' }, [3])).toEqual([])
    })
})

class Configurator extends BaseConfigurator {
    schema = Type.Object({})
    options: GameConfigOptions = [
        {
            ...map,
            options: [
                { name: 'Random', value: 'random' },
                {
                    name: 'Finland',
                    value: 'finland',
                    playerCounts: [3],
                    requires: ['planes'],
                    suggests: ['trade'],
                    excludes: ['polders']
                },
                { name: 'Beehive', value: 'beehive', suggests: ['trade', 'art'] }
            ]
        },
        ...['polders', 'planes', 'trade', 'art'].map((id): BooleanConfigOption => ({
            id,
            type: ConfigOptionType.Boolean,
            name: id,
            description: '',
            default: false
        }))
    ]
}

const configurator = new Configurator()
const OFF = { map: 'random', polders: false, planes: false, trade: false, art: false }

// A host who makes these choices one after the other.
function picksOf(...choices: [id: string, value: string | boolean][]) {
    const picks: GameConfig = {}
    for (const [id, value] of choices) configurator.updateConfig(picks, { id, value })
    return picks
}

const at = (picks: GameConfig, playerCounts = [3]) =>
    tableOptions(configurator.options, picks, playerCounts)

describe('what a choice does to other options', () => {
    it('turns on what it requires and suggests, and hides what it excludes', () => {
        const { offered, config, required } = at(picksOf(['polders', true], ['map', 'finland']))
        expect(offered.map(({ id }) => id)).toEqual(['map', 'planes', 'trade', 'art'])
        expect(config).toEqual({ ...OFF, map: 'finland', planes: true, trade: true })
        expect(required).toEqual([{ optionId: 'planes', requiredBy: 'Finland' }])
    })

    it('lets the host refuse what it suggests, not what it requires', () => {
        const picks = picksOf(['map', 'finland'], ['planes', false], ['trade', false])
        expect(at(picks).config).toMatchObject({ planes: true, trade: false })
    })

    it('takes its options along when it goes, and leaves the host’s own', () => {
        const own = picksOf(['art', true], ['map', 'finland'])
        const gone = { ...OFF, art: true }
        expect(at({ ...own, map: 'random' }).config).toEqual(gone)
        expect(at(own, [3, 4]).config).toEqual(gone)
        expect(at({ ...own, planes: true }, [3, 4]).config).toEqual({ ...gone, planes: true })
    })

    it('leaves on what the host had switched on before a choice suggested it', () => {
        const picks = picksOf(['art', true], ['map', 'beehive'], ['map', 'random'])
        expect(at(picks).config).toEqual({ ...OFF, art: true })
    })

    it('suggests anew with each choice', () => {
        const picks = picksOf(['map', 'finland'], ['trade', false], ['map', 'beehive'])
        expect(at(picks).config).toMatchObject({ trade: true, art: true })
    })
})

describe('optionsInUse', () => {
    it('leaves out what another count uses and what the chosen map rules out', () => {
        const idsFor = (map: string, count: number) =>
            optionsInUse([...configurator.options, { ...options[1], id: 'neutral' }], { map }, [
                count
            ]).map(({ id }) => id)
        expect(idsFor('random', 2)).toEqual([...Object.keys(OFF), 'neutral'])
        expect(idsFor('finland', 3)).toEqual(['map', 'planes', 'trade', 'art'])
    })
})

describe('hostPicks', () => {
    it('leaves out what the stored choices turned on', () => {
        const stored = at(picksOf(['map', 'finland'], ['art', true])).config
        const picks = hostPicks(stored, configurator)
        expect(at(picks).config).toEqual(stored)
        configurator.updateConfig(picks, { id: 'map', value: 'random' })
        expect(at(picks).config).toEqual({ ...OFF, art: true })
    })

    it('keeps a refused suggestion', () => {
        const stored = at(picksOf(['map', 'beehive'], ['trade', false])).config
        expect(at(hostPicks(stored, configurator)).config).toEqual(stored)
    })
})
