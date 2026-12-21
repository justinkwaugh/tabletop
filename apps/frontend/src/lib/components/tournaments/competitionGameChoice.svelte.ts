import {
    defaultGameConfig,
    normalizeGameConfig,
    type ConfigOption,
    type GameCatalogEntry,
    type GameConfig,
    type TournamentScoring
} from '@tabletop/common'
import type { TabletopApi } from '@tabletop/frontend-components'
import type { CatalogService } from '$lib/services/catalogService.svelte'
import type { LibraryService } from '$lib/services/libraryService.svelte'
import { TitleDefinitionLoader } from '$lib/utils/titleDefinitionLoader.svelte'

type TitleCatalog = Pick<CatalogService, 'entries' | 'entriesById' | 'whenReady'>
type TitleLibrary = Pick<LibraryService, 'titlesById' | 'loadTitle'>
type LibraryTitle = LibraryService['titlesById'][string]

export class CompetitionGameChoice {
    titleId = $state('')
    rawConfig: GameConfig = $state({})
    titlesError = $state('')
    eligibleTitleIds: Set<string> | undefined = $state()
    placementTitleIds: Set<string> | undefined = $state()
    chosenScoring: TournamentScoring = $state('splitWinsV1')
    private readonly definitionLoader: TitleDefinitionLoader
    private rawConfigDirty = false

    entry = $derived.by(() => this.catalog.entriesById[this.titleId])
    definition = $derived.by(() => this.library.titlesById[this.titleId])
    get loadingDefinition(): boolean {
        return this.definitionLoader.loading
    }
    get definitionLoadFailed(): boolean {
        return this.definitionLoader.failed
    }
    ready = $derived(Boolean(this.titleId) && this.definition !== undefined)
    supportsPlacement = $derived.by(
        () =>
            this.placementTitleIds?.has(this.titleId) ||
            (this.titleId === this.initialTitleId && this.initialScoring === 'placementV1')
    )
    scoring: TournamentScoring = $derived.by(() =>
        this.supportsPlacement ? this.chosenScoring : 'splitWinsV1'
    )
    config = $derived.by(() =>
        normalizeGameConfig(this.rawConfig, this.definition?.info.configurator)
    )
    titles = $derived.by(() =>
        this.catalog.entries
            .filter(
                (item) => this.eligibleTitleIds?.has(item.id) || item.id === this.initialTitleId
            )
            .sort((a, b) => a.metadata.name.localeCompare(b.metadata.name))
    )

    constructor(
        private readonly catalog: TitleCatalog,
        private readonly library: TitleLibrary,
        private readonly initialTitleId = '',
        initialConfig: GameConfig = {},
        private readonly initialScoring: TournamentScoring = 'splitWinsV1'
    ) {
        this.definitionLoader = new TitleDefinitionLoader(library)
        this.titleId = initialTitleId
        this.rawConfig = { ...initialConfig }
        this.chosenScoring = initialScoring
        void this.catalog.whenReady()
        if (initialTitleId) {
            this.definitionLoader.load(initialTitleId)
        }
    }

    async loadEligibleTitles(api: Pick<TabletopApi, 'listTournamentTitles'>, failureText: string) {
        try {
            const titles = await api.listTournamentTitles()
            this.eligibleTitleIds = new Set(titles.titleIds)
            this.placementTitleIds = new Set(titles.placementTitleIds ?? [])
        } catch {
            this.titlesError = failureText
        }
    }

    select(
        titleId: string,
        onLoaded?: (definition: LibraryTitle) => void
    ): GameCatalogEntry | undefined {
        this.titleId = titleId
        this.rawConfigDirty = false
        this.rawConfig = {}
        const selected = this.catalog.entriesById[titleId]
        this.definitionLoader.load(titleId, (definition) => {
            if (!this.rawConfigDirty) {
                this.rawConfig = defaultGameConfig(definition.info.configurator?.options ?? [])
            }
            onLoaded?.(definition)
        })
        return selected
    }

    retryDefinition(): void {
        this.definitionLoader.retry()
    }

    updateOption(option: ConfigOption, value: string | number | boolean | null) {
        this.rawConfigDirty = true
        const updated = { ...this.config }
        this.definition?.info.configurator?.updateConfig(updated, { id: option.id, value })
        this.rawConfig = updated
    }
}
