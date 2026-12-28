import { describe, expect, it, vi } from 'vitest'
import * as Type from 'typebox'
import * as Value from 'typebox/value'
import {
    BaseConfigurator,
    ConfigOptionType,
    GameCatalogEntry,
    type BooleanConfigOption,
    type GameConfigOptions,
    type GameConfigurator,
    type GameState,
    type HydratedGameState
} from '@tabletop/common'
import type { GameUiDefinition } from '@tabletop/frontend-components'
import { LibraryService, type ModuleImporter } from '$lib/services/libraryService.svelte.js'
import { CompetitionGameChoice } from './competitionGameChoice.svelte.js'

function catalogEntry(id: string, name = id): GameCatalogEntry {
    const entry = Value.Create(GameCatalogEntry)
    entry.id = id
    entry.metadata.name = name
    return entry
}

function uiDefinition(
    id: string,
    configurator?: GameConfigurator
): GameUiDefinition<GameState, HydratedGameState> {
    const entry = catalogEntry(id)
    return {
        info: {
            id,
            metadata: entry.metadata,
            thumbnailUrl: `https://cdn.example/${id}.webp`,
            configurator
        },
        runtime: vi.fn<GameUiDefinition<GameState, HydratedGameState>['runtime']>()
    }
}

function variantConfigurator(
    values: { name: string; value: string; playerCounts?: number[] }[]
): GameConfigurator {
    return {
        schema: Type.Object({ variant: Type.String() }),
        options: [
            {
                id: 'variant',
                type: ConfigOptionType.List,
                name: 'Variant',
                description: 'Variant',
                default: 'standard',
                options: values
            }
        ],
        validateConfig: () => ({ valid: true }),
        updateConfig: () => {}
    }
}

class MapConfigurator extends BaseConfigurator {
    schema = Type.Object({})
    options: GameConfigOptions = [
        {
            id: 'map',
            type: ConfigOptionType.List,
            name: 'Map',
            description: '',
            default: 'random',
            options: [
                { name: 'Random', value: 'random' },
                { name: 'Finland', value: 'finland', requires: ['planes'] }
            ]
        },
        ...['planes', 'trade'].map((id): BooleanConfigOption => ({
            id,
            type: ConfigOptionType.Boolean,
            name: id,
            description: '',
            default: false
        }))
    ]
}

function createLibrary(id: string, importModule: ModuleImporter) {
    const manifest = {
        frontend: { version: '1.0.0' },
        games: [{ gameId: id, packageId: id, logicVersion: '1.0.0', uiVersion: '1.0.0' }]
    }
    return new LibraryService(
        { whenReady: vi.fn(async () => manifest) },
        'https://storage.googleapis.com/tabletop-static',
        { importModule, retryToken: () => 'retry-1', siteUrl: 'https://boardtogether.games/' }
    )
}

describe('CompetitionGameChoice', () => {
    it('tracks loading, failure, retry, and readiness before the title module loads', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const entry = catalogEntry('lowenherz', 'Löwenherz')
        const pending = Promise.withResolvers<Record<string, unknown>>()
        const loadedDef = uiDefinition(
            'lowenherz',
            variantConfigurator([{ name: 'Standard', value: 'standard' }])
        )
        let calls = 0
        const library = createLibrary('lowenherz', async () => {
            calls += 1
            if (calls === 1) return pending.promise
            if (calls === 2) throw new Error('retry failed')
            return { UiDefinition: loadedDef }
        })

        const choice = new CompetitionGameChoice(
            {
                entries: [entry],
                entriesById: { lowenherz: entry },
                whenReady: vi.fn(async () => {})
            },
            library
        )

        choice.select('lowenherz')
        expect(choice.loadingDefinition).toBe(true)
        expect(choice.definitionLoadFailed).toBe(false)
        expect(choice.ready).toBe(false)

        pending.reject(new Error('first load failed'))
        await vi.waitFor(() => expect(choice.loadingDefinition).toBe(false))
        expect(choice.definitionLoadFailed).toBe(true)
        expect(choice.ready).toBe(false)

        choice.retryDefinition()
        await vi.waitFor(() => expect(choice.ready).toBe(true))
        expect(choice.loadingDefinition).toBe(false)
        expect(choice.definitionLoadFailed).toBe(false)
        expect(choice.options.at(4).config).toEqual({ variant: 'standard' })
    })

    it('preserves initial config when editing a draft and retrying its title load', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const entry = catalogEntry('lowenherz', 'Löwenherz')
        const loadedDef = uiDefinition(
            'lowenherz',
            variantConfigurator([
                { name: 'Standard', value: 'standard' },
                { name: 'Deluxe', value: 'deluxe' }
            ])
        )
        let calls = 0
        const library = createLibrary('lowenherz', async () => {
            calls += 1
            if (calls <= 2) throw new Error('transient failure')
            return { UiDefinition: loadedDef }
        })

        const choice = new CompetitionGameChoice(
            {
                entries: [entry],
                entriesById: { lowenherz: entry },
                whenReady: vi.fn(async () => {})
            },
            library,
            'lowenherz',
            { variant: 'deluxe' }
        )

        await vi.waitFor(() => expect(choice.definitionLoadFailed).toBe(true))
        expect(choice.ready).toBe(false)

        choice.retryDefinition()
        await vi.waitFor(() => expect(choice.ready).toBe(true))
        expect(choice.options.at(4).config).toEqual({ variant: 'deluxe' })
    })

    it('lets a map take its modules along when the map of a stored draft changes', async () => {
        const entry = catalogEntry('boats')
        const loadedDef = uiDefinition('boats', new MapConfigurator())
        const choice = new CompetitionGameChoice(
            {
                entries: [entry],
                entriesById: { boats: entry },
                whenReady: vi.fn(async () => {})
            },
            createLibrary('boats', async () => ({ UiDefinition: loadedDef })),
            'boats',
            { map: 'finland', planes: true, trade: true }
        )
        await vi.waitFor(() => expect(choice.ready).toBe(true))
        expect(choice.options.at(3)).toMatchObject({
            config: { map: 'finland', planes: true, trade: true },
            required: [{ optionId: 'planes', requiredBy: 'Finland' }]
        })

        const [map] = choice.options.at(3).offered
        choice.options.pick(map, 'random')
        expect(choice.options.at(3)).toMatchObject({
            config: { map: 'random', planes: false, trade: true },
            required: []
        })
    })

    it('sets a table size to what suits it and keeps the choice for the sizes it suits', async () => {
        const entry = catalogEntry('mexica')
        const loadedDef = uiDefinition(
            'mexica',
            variantConfigurator([
                { name: 'Standard', value: 'standard' },
                { name: 'Duel', value: 'duel', playerCounts: [2] }
            ])
        )
        const choice = new CompetitionGameChoice(
            {
                entries: [entry],
                entriesById: { mexica: entry },
                whenReady: vi.fn(async () => {})
            },
            createLibrary('mexica', async () => ({ UiDefinition: loadedDef })),
            'mexica',
            { variant: 'duel' }
        )
        await vi.waitFor(() => expect(choice.ready).toBe(true))

        expect(choice.options.at(4)).toMatchObject({
            config: { variant: 'standard' },
            unsuited: [{ name: 'Duel', playerCounts: [2] }]
        })
        expect(choice.options.at(2)).toMatchObject({ config: { variant: 'duel' }, unsuited: [] })
    })
})
