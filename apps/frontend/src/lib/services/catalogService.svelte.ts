import type { GameCatalogEntry, User } from '@tabletop/common'
import type { TabletopApi } from '@tabletop/frontend-components'
import { availableCatalogEntries } from '$lib/utils/libraryTitles.js'
import { m } from '$lib/paraglide/messages'

export class CatalogService {
    entries: GameCatalogEntry[] = $state([])
    entriesById: Record<string, GameCatalogEntry> = $state({})
    loading = $state(true)
    private loadPromise?: Promise<void>

    constructor(private readonly api: Pick<TabletopApi, 'getGameCatalog'>) {}

    whenReady(): Promise<void> {
        return (this.loadPromise ??= this.load())
    }

    getEntries(user?: User): GameCatalogEntry[] {
        return availableCatalogEntries(this.entries, user)
    }

    getEntry(id: string): GameCatalogEntry | undefined {
        return this.entriesById[id]
    }

    getNameForTitle(id: string): string {
        return this.entriesById[id]?.metadata.name ?? m.library_unknown_game()
    }

    getThumbnailForTitle(id: string): string {
        return this.entriesById[id]?.thumbnailUrl ?? ''
    }

    private async load(): Promise<void> {
        this.loading = true
        try {
            const loaded = await this.api.getGameCatalog()
            this.entries = loaded
            this.entriesById = Object.fromEntries(loaded.map((entry) => [entry.id, entry]))
        } catch (error) {
            console.error('Could not load the game catalog', error)
            this.loadPromise = undefined
        } finally {
            this.loading = false
        }
    }
}
