import {
    canDiscoverTitle,
    getTitleMaturity,
    TitleMaturity,
    type GameCatalogEntry,
    type GameMetadata,
    type GameState,
    type HydratedGameState,
    type User
} from '@tabletop/common'
import type { GameUiDefinition } from '@tabletop/frontend-components'
import { m } from '$lib/paraglide/messages'

export type LibrarySeries = {
    id: string
    name: string
    description: () => string
    hasLobby: boolean
}

export type SeriesGroup = { series: LibrarySeries; titles: GameCatalogEntry[] }

export type LibraryShelfItem =
    { kind: 'title'; title: GameCatalogEntry } | ({ kind: 'series' } & SeriesGroup)

const librarySeries = new Map<string, LibrarySeries>(
    [
        {
            id: '18xx',
            name: '18xx',
            description: m.library_series_18xx_description,
            hasLobby: true
        },
        {
            id: 'gipf-project',
            name: 'GIPF project',
            description: m.library_series_gipf_project_description,
            hasLobby: false
        }
    ].map((series) => [series.id, series])
)

function titleSortName(name: string): string {
    return name.replace(/^(a|an|the)\s+/i, '')
}

type PrereleaseMaturity = Exclude<TitleMaturity, TitleMaturity.Released>

const PRERELEASE_MESSAGES: Record<
    PrereleaseMaturity,
    { label: () => string; gameHeading: (inputs: { name: string }) => string }
> = {
    [TitleMaturity.Beta]: {
        label: m.library_maturity_beta,
        gameHeading: m.nav_game_heading_beta
    },
    [TitleMaturity.Alpha]: {
        label: m.library_maturity_alpha,
        gameHeading: m.nav_game_heading_alpha
    }
}

export function titleMaturityLabel(metadata: GameMetadata): string | undefined {
    const maturity = getTitleMaturity(metadata)
    return maturity === TitleMaturity.Released ? undefined : PRERELEASE_MESSAGES[maturity].label()
}

export function gameHeading(maturity: TitleMaturity, name: string): string {
    return maturity === TitleMaturity.Released
        ? name
        : PRERELEASE_MESSAGES[maturity].gameHeading({ name })
}

export function playerCountText(metadata: GameMetadata): string {
    return metadata.maxPlayers === metadata.minPlayers
        ? m.player_count({ count: metadata.minPlayers })
        : m.player_count_range({ min: metadata.minPlayers, max: metadata.maxPlayers })
}

export function availableLibraryTitles(
    titlesById: Record<string, GameUiDefinition<GameState, HydratedGameState>>,
    user?: User
): GameUiDefinition<GameState, HydratedGameState>[] {
    return availableCatalogEntries(
        Object.values(titlesById).map((title) => title.info),
        user
    ).map((entry) => titlesById[entry.id])
}

export function availableCatalogEntries(
    entries: GameCatalogEntry[],
    user?: User
): GameCatalogEntry[] {
    return entries
        .filter((entry) => canDiscoverTitle(entry.metadata, user?.roles ?? []))
        .sort((a, b) =>
            titleSortName(a.metadata.name).localeCompare(titleSortName(b.metadata.name))
        )
}

export function librarySeriesById(id: string): LibrarySeries | undefined {
    return librarySeries.get(id)
}

export function titleSeries(metadata: GameMetadata): LibrarySeries | undefined {
    return metadata.series ? librarySeries.get(metadata.series) : undefined
}

export function seriesUrl(series: LibrarySeries): string {
    return `/library/series/${series.id}`
}

export function titleUrl(title: GameCatalogEntry): string {
    return `/library/${title.id}`
}

/** Where the library shelf's series tile leads: the lobby tab when the visitor can see it. */
export function seriesShelfUrl(series: LibrarySeries, signedIn: boolean): string {
    return signedIn && series.hasLobby ? `${seriesUrl(series)}?view=lobby` : seriesUrl(series)
}

function seriesCatalogEntries(
    entries: GameCatalogEntry[],
    series: LibrarySeries
): GameCatalogEntry[] {
    return entries.filter((entry) => entry.metadata.series === series.id)
}

export function availableSeriesEntries(
    entries: GameCatalogEntry[],
    series: LibrarySeries,
    user?: User
): GameCatalogEntry[] {
    return seriesCatalogEntries(availableCatalogEntries(entries, user), series)
}

export function titleShelfItems(entries: GameCatalogEntry[]): LibraryShelfItem[] {
    return entries.map((title) => ({ kind: 'title', title }))
}

function shelfItemName(item: LibraryShelfItem): string {
    return item.kind === 'series' ? item.series.name : item.title.metadata.name
}

/** The series shelved behind one tile: those with more than one of the given titles. */
export function seriesGroups(entries: GameCatalogEntry[]): SeriesGroup[] {
    return [...librarySeries.values()].flatMap((series) => {
        const titles = seriesCatalogEntries(entries, series)
        return titles.length > 1 ? [{ series, titles }] : []
    })
}

export function libraryShelfItems(entries: GameCatalogEntry[]): LibraryShelfItem[] {
    const seriesItems = seriesGroups(entries).map((group) => ({
        kind: 'series' as const,
        ...group
    }))
    const titlesInSeries = new Set(seriesItems.flatMap((item) => item.titles))
    const items = [
        ...seriesItems,
        ...titleShelfItems(entries.filter((entry) => !titlesInSeries.has(entry)))
    ]
    return items.sort((a, b) =>
        titleSortName(shelfItemName(a)).localeCompare(titleSortName(shelfItemName(b)))
    )
}

export function libraryUrl(user?: User): string {
    return user ? '/library' : '/#games'
}
