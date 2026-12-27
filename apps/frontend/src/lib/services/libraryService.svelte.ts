import { untrack } from 'svelte'
import type { GameUiDefinition } from '@tabletop/frontend-components'
import type { GameState, HydratedGameState } from '@tabletop/common'
import type { ManifestGame, ManifestService } from './manifestService.js'
import { gameUiEntryUrl } from '$lib/utils/gameUiEntryUrl.js'
import { PriorityLoadQueue } from '$lib/utils/priorityLoadQueue.js'

export type ModuleImporter = (url: string) => Promise<Record<string, unknown>>

export type LibraryServiceOptions = {
    importModule?: ModuleImporter
    maxConcurrentLoads?: number
    retryToken?: () => string
    siteUrl?: string
}

type InFlightLoad = {
    state: { priority: boolean }
    promise: Promise<GameUiDefinition<GameState, HydratedGameState> | undefined>
}

const DEFAULT_MAX_CONCURRENT_LOADS = 4

export class LibraryService {
    titlesById: Record<string, GameUiDefinition<GameState, HydratedGameState>> = $state({})
    private readonly inFlightById = new Map<string, InFlightLoad>()
    private readonly loadQueue: PriorityLoadQueue
    private readonly importModule: ModuleImporter
    private readonly retryToken: () => string
    private readonly siteUrl: string

    constructor(
        private readonly manifestService: Pick<ManifestService, 'whenReady'>,
        private readonly gameUiBaseUrl: string,
        options: LibraryServiceOptions = {}
    ) {
        this.importModule = options.importModule ?? LibraryService.defaultImportModule
        this.loadQueue = new PriorityLoadQueue(
            options.maxConcurrentLoads ?? DEFAULT_MAX_CONCURRENT_LOADS
        )
        this.retryToken = options.retryToken ?? (() => String(Date.now()))
        this.siteUrl = options.siteUrl ?? import.meta.url
    }

    async loadTitle(
        id: string,
        options?: { priority?: boolean }
    ): Promise<GameUiDefinition<GameState, HydratedGameState> | undefined> {
        const loaded = untrack(() => this.titlesById[id])
        if (loaded) return loaded

        const priority = options?.priority ?? false
        const existing = this.inFlightById.get(id)
        if (existing) {
            if (priority && !existing.state.priority) {
                existing.state.priority = true
                this.loadQueue.promote(id)
            }
            return existing.promise
        }

        const state = { priority }
        const promise = this.fetchAndStoreTitle(id, state).finally(() => {
            if (this.inFlightById.get(id)?.promise === promise) {
                this.inFlightById.delete(id)
            }
        })
        this.inFlightById.set(id, { state, promise })
        return promise
    }

    getTitle(id: string): GameUiDefinition<GameState, HydratedGameState> | undefined {
        return this.titlesById[id]
    }

    private static defaultImportModule(url: string): Promise<Record<string, unknown>> {
        return import(/* @vite-ignore */ url)
    }

    private async fetchAndStoreTitle(
        id: string,
        state: { priority: boolean }
    ): Promise<GameUiDefinition<GameState, HydratedGameState> | undefined> {
        let game: ManifestGame | undefined
        try {
            const manifest = await this.manifestService.whenReady()
            game = manifest.games.find((candidate) => candidate.gameId === id)
        } catch (error) {
            console.error(`Could not load manifest while loading game module for ${id}`, error)
            return undefined
        }

        if (!game) return undefined

        const definition = await this.loadQueue.run(id, state.priority, () =>
            this.importGameDefinition(game)
        )
        if (definition) {
            this.titlesById[id] = definition
        }
        return definition
    }

    private async importGameDefinition(
        game: ManifestGame
    ): Promise<GameUiDefinition<GameState, HydratedGameState> | undefined> {
        const entryUrl = gameUiEntryUrl(game, this.gameUiBaseUrl, this.siteUrl)
        try {
            const definition = await this.importAndValidate(entryUrl, game.gameId)
            return this.withSiteRuntimeFallback(definition, game)
        } catch (error) {
            console.error(
                `Could not load game module for ${game.gameId} (${game.packageId}) at ${game.uiVersion}`,
                error
            )
        }

        try {
            return await this.importFromSite(game)
        } catch (retryError) {
            console.error(
                `Retry failed for game module ${game.gameId} (${game.packageId}) at ${game.uiVersion}`,
                retryError
            )
            return undefined
        }
    }

    // Safari can keep the wrong body for any script in a game's import graph. A query string on the
    // entry leaves its imports at their cached addresses; the site's own origin changes them all.
    private async importFromSite(
        game: ManifestGame
    ): Promise<GameUiDefinition<GameState, HydratedGameState>> {
        const siteEntryUrl = gameUiEntryUrl(game, '', this.siteUrl)
        return await this.importAndValidate(
            this.cacheBustedUrl(siteEntryUrl, this.retryToken()),
            game.gameId
        )
    }

    private withSiteRuntimeFallback(
        definition: GameUiDefinition<GameState, HydratedGameState>,
        game: ManifestGame
    ): GameUiDefinition<GameState, HydratedGameState> {
        return {
            ...definition,
            runtime: async () => {
                try {
                    return await this.loadRuntime(definition)
                } catch (error) {
                    console.error(
                        `Could not load game runtime for ${game.gameId} (${game.packageId}) at ${game.uiVersion}`,
                        error
                    )
                }
                return await this.loadRuntime(await this.importFromSite(game))
            }
        }
    }

    private async loadRuntime(definition: GameUiDefinition<GameState, HydratedGameState>) {
        const runtime = await definition.runtime()
        if (!runtime?.sessionClass) {
            throw new Error('Missing UiRuntime export')
        }
        return runtime
    }

    private async importAndValidate(
        url: string,
        gameId: string
    ): Promise<GameUiDefinition<GameState, HydratedGameState>> {
        const gameModule = await this.importModule(url)
        const candidate = gameModule['UiDefinition']
        if (!candidate) {
            throw new Error('Missing UiDefinition export')
        }
        if (!this.isGameUiDefinition(candidate)) {
            throw new Error('Invalid UiDefinition export')
        }
        if (candidate.info.id !== gameId) {
            throw new Error(
                `Mismatched UiDefinition id: expected ${gameId}, got ${candidate.info.id}`
            )
        }
        return candidate
    }

    private isGameUiDefinition(
        value: unknown
    ): value is GameUiDefinition<GameState, HydratedGameState> {
        if (typeof value !== 'object' || value === null) return false
        if (!('info' in value) || !('runtime' in value)) return false
        if (typeof value.runtime !== 'function') return false
        const { info } = value
        if (typeof info !== 'object' || info === null) return false
        if (!('id' in info) || typeof info.id !== 'string') return false
        if (!('metadata' in info) || typeof info.metadata !== 'object' || info.metadata === null) {
            return false
        }
        return true
    }

    private cacheBustedUrl(entryUrl: string, token: string): string {
        const url = new URL(entryUrl)
        url.searchParams.set('retry', token)
        return url.href
    }
}
