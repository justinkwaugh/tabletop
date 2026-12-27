import type { GameCatalogEntry, GameConfig, TournamentScoring } from '@tabletop/common'
import type { TabletopApi } from '@tabletop/frontend-components'
import type { CatalogService } from '$lib/services/catalogService.svelte'
import type { LibraryService } from '$lib/services/libraryService.svelte'
import { TitleDefinitionLoader } from '$lib/utils/titleDefinitionLoader.svelte'
import { OptionPicks } from './optionPicks.svelte.js'

type TitleCatalog = Pick<CatalogService, 'entries' | 'entriesById' | 'whenReady'>
type TitleLibrary = Pick<LibraryService, 'titlesById' | 'loadTitle'>

export class CompetitionGameChoice {
    titleId = $state('')
    titlesError = $state('')
    eligibleTitleIds: Set<string> | undefined = $state()
    placementTitleIds: Set<string> | undefined = $state()
    chosenScoring: TournamentScoring = $state('splitWinsV1')
    readonly options: OptionPicks
    private readonly definitionLoader: TitleDefinitionLoader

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
        initialConfig?: GameConfig,
        private readonly initialScoring: TournamentScoring = 'splitWinsV1'
    ) {
        this.definitionLoader = new TitleDefinitionLoader(library)
        this.titleId = initialTitleId
        this.options = new OptionPicks(() => this.definition?.info.configurator, initialConfig)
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

    select(titleId: string): GameCatalogEntry | undefined {
        this.titleId = titleId
        this.options.clear()
        this.definitionLoader.load(titleId)
        return this.catalog.entriesById[titleId]
    }

    retryDefinition(): void {
        this.definitionLoader.retry()
    }
}
