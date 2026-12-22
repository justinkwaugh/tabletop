import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'
import { ConfigOptionType, GameCatalogEntry, type GameConfigOptions } from '@tabletop/common'
import * as Value from 'typebox/value'
import catalogRoute from './catalog.js'

function makeEntry(id: string): GameCatalogEntry {
    const entry = Value.Create(GameCatalogEntry)
    entry.id = id
    entry.metadata.name = `Title ${id}`
    entry.thumbnailUrl = `/games/${id}/cover.png`
    return entry
}

async function createServer({
    manifestIds,
    entries,
    configOptionsById,
    onGetCatalog
}: {
    manifestIds: string[]
    entries: GameCatalogEntry[]
    configOptionsById: Record<string, GameConfigOptions | undefined | null>
    onGetCatalog?: () => void
}) {
    const server = Fastify()
    server.decorate('libraryService', {
        getServedManifest: async () => ({
            frontend: { version: '1.0.0' },
            games: manifestIds.map((gameId) => ({
                gameId,
                packageId: gameId,
                logicVersion: '1.0.0',
                uiVersion: '1.0.0',
                priorLogicVersions: [],
                priorUiVersions: []
            }))
        }),
        getGeneration: (id: string) => {
            if (!(id in configOptionsById)) return undefined
            const options = configOptionsById[id]
            return {
                definition: {
                    info: {
                        configurator: options === null ? undefined : { options }
                    }
                }
            }
        }
    } as never)
    server.decorate('catalogService', {
        getCatalog: async () => {
            onGetCatalog?.()
            return entries
        }
    } as never)
    await server.register(catalogRoute)
    await server.ready()
    return server
}

describe('GET /catalog', () => {
    it('attaches configOptions from served title definitions and caches complete responses', async () => {
        const options: GameConfigOptions = [
            {
                id: 'expert',
                type: ConfigOptionType.Boolean,
                name: 'Expert',
                description: 'Expert rules',
                default: false
            }
        ]
        const alpha = makeEntry('alpha')
        const beta = makeEntry('beta')
        const server = await createServer({
            manifestIds: ['alpha', 'beta'],
            entries: [alpha, beta],
            configOptionsById: {
                alpha: options,
                beta: null
            }
        })
        try {
            const response = await server.inject('/catalog')
            expect(response.statusCode).toBe(200)
            expect(response.headers['cache-control']).toBe('public, max-age=60')
            expect(response.json()).toEqual({
                status: 'ok',
                payload: [
                    { ...alpha, configOptions: options },
                    { ...beta, configOptions: [] }
                ]
            })
        } finally {
            await server.close()
        }
    })

    it('uses no-store when a catalog entry lacks a loaded definition', async () => {
        const alpha = makeEntry('alpha')
        const server = await createServer({
            manifestIds: ['alpha'],
            entries: [alpha],
            configOptionsById: {}
        })
        try {
            const response = await server.inject('/catalog')
            expect(response.statusCode).toBe(200)
            expect(response.headers['cache-control']).toBe('no-store')
            expect(response.json()).toEqual({
                status: 'ok',
                payload: [alpha]
            })
        } finally {
            await server.close()
        }
    })

    it('pins definitions to the manifest generation before awaiting catalogService.getCatalog', async () => {
        const v1Options: GameConfigOptions = [
            {
                id: 'mode',
                type: ConfigOptionType.Boolean,
                name: 'Mode v1',
                description: 'Original option',
                default: false
            }
        ]
        const v2Options: GameConfigOptions = [
            {
                id: 'mode',
                type: ConfigOptionType.Boolean,
                name: 'Mode v2',
                description: 'Activated during getCatalog',
                default: true
            }
        ]
        const alpha = makeEntry('alpha')
        const configOptionsById: Record<string, GameConfigOptions | undefined | null> = {
            alpha: v1Options
        }
        const server = await createServer({
            manifestIds: ['alpha'],
            entries: [alpha],
            configOptionsById,
            onGetCatalog: () => {
                configOptionsById.alpha = v2Options
            }
        })
        try {
            const response = await server.inject('/catalog')
            expect(response.statusCode).toBe(200)
            expect(response.headers['cache-control']).toBe('public, max-age=60')
            expect(response.json()).toEqual({
                status: 'ok',
                payload: [{ ...alpha, configOptions: v1Options }]
            })
        } finally {
            await server.close()
        }
    })
})
