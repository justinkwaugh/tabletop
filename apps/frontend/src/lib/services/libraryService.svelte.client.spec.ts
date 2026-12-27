import { flushSync } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as Value from 'typebox/value'
import { assertExists, GameCatalogEntry } from '@tabletop/common'
import type { GameUiDefinition } from '@tabletop/frontend-components'
import type { GameState, HydratedGameState } from '@tabletop/common'
import { LibraryService } from './libraryService.svelte.js'

function uiDefinition(id: string): GameUiDefinition<GameState, HydratedGameState> {
    const entry = Value.Create(GameCatalogEntry)
    return {
        info: {
            id,
            metadata: entry.metadata,
            thumbnailUrl: `https://cdn.example/${id}.webp`
        },
        runtime: vi.fn<GameUiDefinition<GameState, HydratedGameState>['runtime']>()
    }
}

afterEach(() => {
    vi.restoreAllMocks()
})

describe('LibraryService reactivity', () => {
    it('does not re-import a failed title when another title finishes loading inside an effect', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const okGate = Promise.withResolvers<Record<string, unknown>>()
        const importsById: Record<string, number> = {}
        const manifest = {
            frontend: { version: '1.0.0' },
            games: [
                { gameId: 'ok', packageId: 'ok', logicVersion: '1.0.0', uiVersion: '1.0.0' },
                { gameId: 'broken', packageId: 'broken', logicVersion: '1.0.0', uiVersion: '1.0.0' }
            ]
        }

        const service = new LibraryService(
            { whenReady: vi.fn(async () => manifest) },
            'https://storage.googleapis.com/tabletop-static',
            {
                importModule: async (url) => {
                    const match = url.match(/\/games\/([^/]+)\//)
                    assertExists(match)
                    const id = match[1]
                    importsById[id] = (importsById[id] ?? 0) + 1
                    if (id === 'broken') {
                        throw new Error('broken artifact')
                    }
                    return await okGate.promise
                },
                retryToken: () => 'retry-1',
                siteUrl: 'https://boardtogether.games/'
            }
        )

        let effectRuns = 0
        const cleanup = $effect.root(() => {
            $effect(() => {
                effectRuns += 1
                void service.loadTitle('ok')
                void service.loadTitle('broken')
            })
        })

        try {
            flushSync()
            expect(effectRuns).toBe(1)

            // Wait for broken's initial load + 1 cache-busted retry to finish
            await vi.waitFor(() => expect(importsById['broken']).toBe(2))
            await vi.waitFor(() => expect(importsById['ok']).toBe(1))

            // Resolve 'ok', writing service.titlesById['ok']
            okGate.resolve({ UiDefinition: uiDefinition('ok') })
            await vi.waitFor(() => expect(service.getTitle('ok')).toBeDefined())
            flushSync()

            // Effect must not have re-run, and 'broken' must not have been re-imported
            expect(effectRuns).toBe(1)
            expect(importsById['broken']).toBe(2)
        } finally {
            cleanup()
        }
    })
})
