import { afterEach, describe, expect, it, vi } from 'vitest'
import * as Value from 'typebox/value'
import { GameCatalogEntry } from '@tabletop/common'
import { CatalogService } from './catalogService.svelte.js'

function entry(id: string, name: string, thumbnailUrl = `https://cdn.example/${id}.webp`) {
    const created = Value.Create(GameCatalogEntry)
    created.id = id
    created.metadata.name = name
    created.thumbnailUrl = thumbnailUrl
    return created
}

afterEach(() => {
    vi.restoreAllMocks()
})

describe('CatalogService', () => {
    it('indexes loaded entries by id for name and thumbnail lookup', async () => {
        const lowenherz = entry('lowenherz', 'Löwenherz')
        const api = { getGameCatalog: vi.fn(async () => [lowenherz]) }
        const service = new CatalogService(api)

        expect(service.loading).toBe(true)
        await service.whenReady()

        expect(service.loading).toBe(false)
        expect(service.getEntry('lowenherz')).toEqual(lowenherz)
        expect(service.getNameForTitle('lowenherz')).toBe('Löwenherz')
        expect(service.getThumbnailForTitle('lowenherz')).toBe('https://cdn.example/lowenherz.webp')
    })

    it('retries loading after a failed catalog request', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const bridges = entry('bridges', 'Bridges of Shangri-La')
        const api = {
            getGameCatalog: vi
                .fn<() => Promise<GameCatalogEntry[]>>()
                .mockRejectedValueOnce(new Error('offline'))
                .mockResolvedValueOnce([bridges])
        }
        const service = new CatalogService(api)

        await service.whenReady()
        expect(service.entries).toEqual([])
        expect(service.loading).toBe(false)

        await service.whenReady()
        expect(api.getGameCatalog).toHaveBeenCalledTimes(2)
        expect(service.getEntry('bridges')).toEqual(bridges)
    })
})
