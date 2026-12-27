import { afterEach, describe, expect, it, vi } from 'vitest'
import * as Value from 'typebox/value'
import { assertExists, GameCatalogEntry } from '@tabletop/common'
import type { GameUiDefinition } from '@tabletop/frontend-components'
import type { GameState, HydratedGameState } from '@tabletop/common'
import { LibraryService, type ModuleImporter } from './libraryService.svelte.js'
import type { ManifestGame, ManifestResponse } from './manifestService.js'

function manifestGame(gameId: string, packageId = gameId, uiVersion = '1.0.0'): ManifestGame {
    return {
        gameId,
        packageId,
        logicVersion: '1.0.0',
        uiVersion
    }
}

function uiDefinition(id: string, name = id): GameUiDefinition<GameState, HydratedGameState> {
    const entry = Value.Create(GameCatalogEntry)
    return {
        info: {
            id,
            metadata: { ...entry.metadata, name },
            thumbnailUrl: `https://cdn.example/${id}/cover.webp`
        },
        runtime: vi.fn<GameUiDefinition<GameState, HydratedGameState>['runtime']>()
    }
}

function gameIdFromUrl(url: string): string {
    const match = url.match(/\/games\/([^/]+)\//)
    assertExists(match, `Expected game id in URL: ${url}`)
    return match[1]
}

function resolveGate(
    gates: Map<string, PromiseWithResolvers<Record<string, unknown>>>,
    id: string,
    definition = uiDefinition(id)
) {
    const gate = gates.get(id)
    assertExists(gate, `Expected load gate for ${id}`)
    gate.resolve({ UiDefinition: definition })
    return definition
}

function createFixture(
    games: ManifestGame[],
    importModule: ModuleImporter,
    options?: {
        maxConcurrentLoads?: number
        retryToken?: () => string
    }
) {
    const manifest: ManifestResponse = {
        frontend: { version: '1.0.0' },
        games
    }
    const manifestService = {
        whenReady: vi.fn(async () => manifest)
    }
    const service = new LibraryService(
        manifestService,
        'https://storage.googleapis.com/tabletop-static',
        {
            importModule,
            maxConcurrentLoads: options?.maxConcurrentLoads,
            retryToken: options?.retryToken ?? (() => 'retry-1'),
            siteUrl: 'https://boardtogether.games/'
        }
    )
    return { service, manifestService }
}

afterEach(() => {
    vi.restoreAllMocks()
})

describe('LibraryService', () => {
    it('loads only the requested title without importing other manifest games', async () => {
        const importedUrls: string[] = []
        const { service } = createFixture(
            [
                manifestGame('lowenherz', 'lowenherz', '4.3.2'),
                manifestGame('bridges', 'bridges', '6.1.0')
            ],
            async (url) => {
                importedUrls.push(url)
                return { UiDefinition: uiDefinition('lowenherz', 'Löwenherz') }
            }
        )

        expect(importedUrls).toEqual([])

        const loaded = await service.loadTitle('lowenherz')
        expect(loaded?.info.id).toBe('lowenherz')
        expect(service.getTitle('lowenherz')).toBe(loaded)
        expect(service.getTitle('bridges')).toBeUndefined()
        expect(importedUrls).toEqual([
            'https://storage.googleapis.com/tabletop-static/games/lowenherz/ui/4.3.2/index.js'
        ])
    })

    it('deduplicates concurrent loads for the same title and caches loaded definitions', async () => {
        const deferred = Promise.withResolvers<Record<string, unknown>>()
        const importer = vi.fn(() => deferred.promise)
        const { service } = createFixture([manifestGame('lowenherz')], importer)

        const first = service.loadTitle('lowenherz')
        const second = service.loadTitle('lowenherz')
        await vi.waitFor(() => expect(importer).toHaveBeenCalledTimes(1))

        const def = uiDefinition('lowenherz')
        deferred.resolve({ UiDefinition: def })
        const loaded = await first
        expect(loaded?.info).toBe(def.info)
        expect(await second).toBe(loaded)

        expect(await service.loadTitle('lowenherz')).toBe(loaded)
        expect(importer).toHaveBeenCalledTimes(1)
    })

    it('caps concurrent module imports and lets priority loads jump the queue', async () => {
        const order: string[] = []
        let active = 0
        let peakActive = 0
        const gates = new Map<string, PromiseWithResolvers<Record<string, unknown>>>()
        const games = ['g1', 'g2', 'g3', 'g4', 'g5'].map((id) => manifestGame(id))

        const { service } = createFixture(
            games,
            async (url) => {
                const id = gameIdFromUrl(url)
                order.push(id)
                active += 1
                peakActive = Math.max(peakActive, active)
                const gate = Promise.withResolvers<Record<string, unknown>>()
                gates.set(id, gate)
                try {
                    return await gate.promise
                } finally {
                    active -= 1
                }
            },
            { maxConcurrentLoads: 2 }
        )

        const p1 = service.loadTitle('g1')
        const p2 = service.loadTitle('g2')
        const p3 = service.loadTitle('g3')
        const p4 = service.loadTitle('g4')
        const p5 = service.loadTitle('g5', { priority: true })

        await vi.waitFor(() => expect(order).toEqual(['g1', 'g2']))
        expect(peakActive).toBe(2)

        resolveGate(gates, 'g1')
        await p1
        await vi.waitFor(() => expect(order).toEqual(['g1', 'g2', 'g5']))

        resolveGate(gates, 'g2')
        resolveGate(gates, 'g5')
        await Promise.all([p2, p5])
        await vi.waitFor(() => expect(gates.has('g3') && gates.has('g4')).toBe(true))

        resolveGate(gates, 'g3')
        resolveGate(gates, 'g4')
        await Promise.all([p3, p4])
        expect(peakActive).toBe(2)
    })

    it('never exceeds maxConcurrentLoads when a new caller arrives during a slot handoff', async () => {
        let active = 0
        let peakActive = 0
        const gates = new Map<string, PromiseWithResolvers<Record<string, unknown>>>()
        const games = ['g1', 'g2', 'g3', 'g4'].map((id) => manifestGame(id))

        const { service } = createFixture(
            games,
            async (url) => {
                const id = gameIdFromUrl(url)
                active += 1
                peakActive = Math.max(peakActive, active)
                const gate = Promise.withResolvers<Record<string, unknown>>()
                gates.set(id, gate)
                try {
                    return await gate.promise
                } finally {
                    active -= 1
                }
            },
            { maxConcurrentLoads: 1 }
        )

        const p1 = service.loadTitle('g1')
        const p2 = service.loadTitle('g2')
        await vi.waitFor(() => expect(gates.has('g1')).toBe(true))

        resolveGate(gates, 'g1')
        const p3 = service.loadTitle('g3')
        const p4 = service.loadTitle('g4')
        await p1
        await vi.waitFor(() => expect(gates.has('g2')).toBe(true))
        expect(peakActive).toBe(1)

        resolveGate(gates, 'g2')
        await p2
        await vi.waitFor(() => expect(gates.has('g3')).toBe(true))
        expect(peakActive).toBe(1)

        resolveGate(gates, 'g3')
        await p3
        await vi.waitFor(() => expect(gates.has('g4')).toBe(true))
        expect(peakActive).toBe(1)

        resolveGate(gates, 'g4')
        await p4
        expect(peakActive).toBe(1)
    })

    it('promotes an already-queued title to the front when requested with priority', async () => {
        const order: string[] = []
        const gates = new Map<string, PromiseWithResolvers<Record<string, unknown>>>()
        const games = ['g1', 'g2', 'g3'].map((id) => manifestGame(id))

        const { service } = createFixture(
            games,
            async (url) => {
                const id = gameIdFromUrl(url)
                order.push(id)
                const gate = Promise.withResolvers<Record<string, unknown>>()
                gates.set(id, gate)
                return await gate.promise
            },
            { maxConcurrentLoads: 1 }
        )

        const p1 = service.loadTitle('g1')
        const p2 = service.loadTitle('g2')
        const p3 = service.loadTitle('g3')
        await vi.waitFor(() => expect(order).toEqual(['g1']))

        const promoted = service.loadTitle('g3', { priority: true })
        resolveGate(gates, 'g1')
        await p1
        await vi.waitFor(() => expect(order).toEqual(['g1', 'g3']))

        const def3 = resolveGate(gates, 'g3')
        const loaded3 = await promoted
        expect(loaded3?.info).toBe(def3.info)
        expect(await p3).toBe(loaded3)

        await vi.waitFor(() => expect(order).toEqual(['g1', 'g3', 'g2']))
        resolveGate(gates, 'g2')
        await p2
    })

    it('logs errors and retries once from the site origin when the entry import throws', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
        const urls: string[] = []
        const def = uiDefinition('lowenherz')
        const { service } = createFixture(
            [manifestGame('lowenherz', 'lowenherz', '4.3.2')],
            async (url) => {
                urls.push(url)
                if (urls.length === 1) {
                    throw new Error('Failed to load swapped entry module')
                }
                return { UiDefinition: def }
            }
        )

        const loaded = await service.loadTitle('lowenherz')
        expect(loaded).toBe(def)
        expect(urls).toEqual([
            'https://storage.googleapis.com/tabletop-static/games/lowenherz/ui/4.3.2/index.js',
            'https://boardtogether.games/games/lowenherz/ui/4.3.2/index.js?retry=retry-1'
        ])
        expect(errorSpy).toHaveBeenCalledWith(
            expect.stringContaining('lowenherz'),
            expect.objectContaining({ message: 'Failed to load swapped entry module' })
        )
    })

    it('retries from the site origin when a cached response serves the wrong game module', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
        const urls: string[] = []
        const wrongDef = uiDefinition('1880-romania')
        const rightDef = uiDefinition('lowenherz')
        const { service } = createFixture(
            [manifestGame('lowenherz', 'lowenherz', '4.3.2')],
            async (url) => {
                urls.push(url)
                if (urls.length === 1) {
                    return { UiDefinition: wrongDef }
                }
                return { UiDefinition: rightDef }
            }
        )

        const loaded = await service.loadTitle('lowenherz')
        expect(loaded).toBe(rightDef)
        expect(urls).toHaveLength(2)
        expect(urls[1]).toBe(
            'https://boardtogether.games/games/lowenherz/ui/4.3.2/index.js?retry=retry-1'
        )
        expect(errorSpy).toHaveBeenCalledWith(
            expect.stringContaining('lowenherz'),
            expect.objectContaining({
                message: 'Mismatched UiDefinition id: expected lowenherz, got 1880-romania'
            })
        )
    })

    it('retries from the site origin when UiDefinition export is missing or malformed and does not permanently cache failures', async () => {
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
        let calls = 0
        const def = uiDefinition('lowenherz')
        const { service } = createFixture([manifestGame('lowenherz')], async () => {
            calls += 1
            if (calls === 1) {
                return { e: 1, t: 2 }
            }
            if (calls === 2) {
                return { UiDefinition: { info: { id: 'lowenherz' } } }
            }
            return { UiDefinition: def }
        })

        expect(await service.loadTitle('lowenherz')).toBeUndefined()
        expect(calls).toBe(2)
        expect(errorSpy).toHaveBeenCalledTimes(2)

        expect((await service.loadTitle('lowenherz'))?.info).toBe(def.info)
        expect(calls).toBe(3)
    })

    it.each([
        {
            failure: 'throws',
            brokenRuntime: async () => {
                throw new Error('Importing binding name is not found')
            },
            message: 'Importing binding name is not found'
        },
        {
            failure: 'comes from the wrong script',
            brokenRuntime: async () => undefined,
            message: 'Missing UiRuntime export'
        }
    ])(
        'loads the runtime from the site origin when the first one $failure',
        async ({ brokenRuntime, message }) => {
            const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
            const urls: string[] = []
            const siteRuntime = { sessionClass: class {} }
            const { info } = uiDefinition('the-old-prince')
            const { service } = createFixture(
                [manifestGame('the-old-prince', 'the-old-prince', '19.12.1')],
                async (url) => {
                    urls.push(url)
                    const runtime = url.startsWith('https://boardtogether.games/')
                        ? async () => siteRuntime
                        : brokenRuntime
                    return { UiDefinition: { info, runtime } }
                }
            )

            const loaded = await service.loadTitle('the-old-prince')
            assertExists(loaded)
            expect(urls).toHaveLength(1)

            expect(await loaded.runtime()).toBe(siteRuntime)
            expect(urls).toEqual([
                'https://storage.googleapis.com/tabletop-static/games/the-old-prince/ui/19.12.1/index.js',
                'https://boardtogether.games/games/the-old-prince/ui/19.12.1/index.js?retry=retry-1'
            ])
            expect(errorSpy).toHaveBeenCalledWith(
                expect.stringContaining('Could not load game runtime for the-old-prince'),
                expect.objectContaining({ message })
            )
        }
    )

    it('does not touch the site origin when the runtime loads', async () => {
        const urls: string[] = []
        const runtime = { sessionClass: class {} }
        const { info } = uiDefinition('the-old-prince')
        const { service } = createFixture([manifestGame('the-old-prince')], async (url) => {
            urls.push(url)
            return { UiDefinition: { info, runtime: async () => runtime } }
        })

        const loaded = await service.loadTitle('the-old-prince')
        assertExists(loaded)
        expect(await loaded.runtime()).toBe(runtime)
        expect(urls).toHaveLength(1)
    })
})
