import {
    GamePace,
    GameStatus,
    listedPlayerCounts,
    listingMatches,
    lobbyListing,
    NO_LOBBY_FILTER,
    PlayerStatus,
    takenSeats,
    type Game,
    type GameCatalogEntry,
    type GameMetadata,
    type LobbyFilter,
    type Player
} from '@tabletop/common'
import { m } from '$lib/paraglide/messages'
import { hasPendingGameInvitation } from './gameInvitation'
import { awaitedFromUserNonHotseat, type UserAwaited } from './dashboardGames'
import type { DisplayedGameOption } from './gameOptions'
import type { LibrarySeries, SeriesGroup } from './libraryTitles'
import {
    playerHighlight,
    playersHostFirst,
    playerStatusDisplay,
    type PlayerHighlight
} from './player'

export const SERIES_VIEWS = ['titles', 'lobby', 'finished'] as const
export type SeriesView = (typeof SERIES_VIEWS)[number]

export type SeriesFilter = {
    view: SeriesView
    titleIds: string[]
    seriesIds: string[]
    seats?: number
    pace?: GamePace
}

export const PACE_FILTERS: readonly { pace: GamePace; label: () => string }[] = [
    { pace: GamePace.Daily, label: m.library_pace_daily_or_faster },
    { pace: GamePace.Brisk, label: m.library_pace_brisk_or_faster },
    { pace: GamePace.Fast, label: m.library_pace_fast_or_faster },
    { pace: GamePace.Live, label: m.library_pace_live }
]

export type TitleGameCounts = { open: number; inProgress: number }

export type PickerTitle = { entry: GameCatalogEntry; counts: TitleGameCounts }

export type PickerSeries = { group: SeriesGroup; counts: TitleGameCounts }

export type TitleSelection = Pick<SeriesFilter, 'titleIds' | 'seriesIds'>

export type LobbyEntry =
    'join' | 'joined' | 'full' | 'yourTurn' | 'answerRequest' | 'enter' | 'watch' | 'revisit'

const NO_GAMES: TitleGameCounts = { open: 0, inProgress: 0 }

export type SeriesPageView = { tabbed: boolean; view: SeriesView }

export function seriesPageView(
    series: Pick<LibrarySeries, 'hasLobby'>,
    signedIn: boolean,
    filter: SeriesFilter
): SeriesPageView {
    const tabbed = signedIn && series.hasLobby
    return { tabbed, view: tabbed ? filter.view : 'titles' }
}

export function paceFilterOf(value: string | null): GamePace | undefined {
    return PACE_FILTERS.find((filter) => filter.pace === value)?.pace
}

export function parseSeriesFilter(
    params: URLSearchParams,
    knownTitleIds: string[],
    knownSeriesIds: string[] = []
): SeriesFilter {
    const view = SERIES_VIEWS.find((candidate) => candidate === params.get('view')) ?? 'titles'
    const listed = (name: string, known: string[]) =>
        (params.get(name) ?? '').split(',').filter((id) => known.includes(id))
    const seats = Number(params.get('players'))
    const pace = paceFilterOf(params.get('pace'))
    return {
        view,
        titleIds: listed('titles', knownTitleIds),
        seriesIds: listed('series', knownSeriesIds),
        seats: Number.isInteger(seats) && seats > 0 ? seats : undefined,
        pace
    }
}

export function seriesFilterSearch(filter: SeriesFilter): string {
    const params = new URLSearchParams()
    if (filter.view !== 'titles') params.set('view', filter.view)
    if (filter.seriesIds.length > 0) params.set('series', filter.seriesIds.join(','))
    if (filter.titleIds.length > 0) params.set('titles', filter.titleIds.join(','))
    if (filter.seats !== undefined) params.set('players', String(filter.seats))
    if (filter.pace !== undefined) params.set('pace', filter.pace)
    const search = params.toString()
    return search ? `?${search}` : '?'
}

export function shortTitleName(metadata: GameMetadata): string {
    return metadata.name.split(':')[0]
}

export function titleGameCounts(
    open: Game[],
    inProgressCounts: Readonly<Record<string, number>>
): Map<string, TitleGameCounts> {
    const counts = new Map<string, TitleGameCounts>(
        Object.entries(inProgressCounts).map(([titleId, inProgress]) => [
            titleId,
            { open: 0, inProgress }
        ])
    )
    for (const game of open) {
        const current = counts.get(game.typeId) ?? { ...NO_GAMES }
        counts.set(game.typeId, { ...current, open: current.open + 1 })
    }
    return counts
}

export function pickerTitles(
    entries: GameCatalogEntry[],
    counts: Map<string, TitleGameCounts>,
    search: string
): { active: PickerTitle[]; quiet: PickerTitle[] } {
    const titles = entries
        .filter((entry) => titleMatchesSearch(entry.metadata, search))
        .map((entry) => ({ entry, counts: counts.get(entry.id) ?? NO_GAMES }))
    const active = titles
        .filter(({ counts }) => counts.open + counts.inProgress > 0)
        .sort(
            (a, b) =>
                b.counts.open - a.counts.open ||
                b.counts.inProgress - a.counts.inProgress ||
                a.entry.metadata.name.localeCompare(b.entry.metadata.name)
        )
    const quiet = titles.filter(({ counts }) => counts.open + counts.inProgress === 0)
    return { active, quiet }
}

export function pickerSeries(
    groups: SeriesGroup[],
    counts: Map<string, TitleGameCounts>,
    search: string
): PickerSeries[] {
    return groups
        .filter((group) => nameMatchesSearch(group.series.name, search))
        .map((group) => ({
            group,
            counts: group.titles.reduce(
                (total, title) => {
                    const titleCounts = counts.get(title.id) ?? NO_GAMES
                    return {
                        open: total.open + titleCounts.open,
                        inProgress: total.inProgress + titleCounts.inProgress
                    }
                },
                { ...NO_GAMES }
            )
        }))
}

export function selectedTitleIds(selection: TitleSelection, groups: SeriesGroup[]): Set<string> {
    const throughSeries = groups
        .filter((group) => selection.seriesIds.includes(group.series.id))
        .flatMap((group) => group.titles.map((title) => title.id))
    return new Set([...selection.titleIds, ...throughSeries])
}

export function toggleSeries(selection: TitleSelection, group: SeriesGroup): TitleSelection {
    const { id } = group.series
    if (selection.seriesIds.includes(id))
        return {
            ...selection,
            seriesIds: selection.seriesIds.filter((seriesId) => seriesId !== id)
        }
    const inSeries = new Set(group.titles.map((title) => title.id))
    return {
        titleIds: selection.titleIds.filter((titleId) => !inSeries.has(titleId)),
        seriesIds: [...selection.seriesIds, id]
    }
}

export function toggleTitle(selection: TitleSelection, titleId: string): TitleSelection {
    return {
        ...selection,
        titleIds: selection.titleIds.includes(titleId)
            ? selection.titleIds.filter((selectedId) => selectedId !== titleId)
            : [...selection.titleIds, titleId]
    }
}

export function titleMatchesSearch(metadata: GameMetadata, search: string): boolean {
    return nameMatchesSearch(metadata.name, search)
}

function nameMatchesSearch(name: string, search: string): boolean {
    return name.toLowerCase().includes(search.trim().toLowerCase())
}

/** The server's filter for a view; pace narrows only the lobby. */
export function lobbyFilterOf(filter: SeriesFilter): LobbyFilter {
    return {
        titleIds: filter.titleIds,
        seriesIds: filter.seriesIds,
        ...(filter.seats !== undefined ? { seats: filter.seats } : {}),
        ...(filter.view === 'lobby' && filter.pace !== undefined ? { pace: filter.pace } : {})
    }
}

export function gameMatchesFilter(game: Game, filter: SeriesFilter): boolean {
    return listingMatches(lobbyListing(game, 'open'), lobbyFilterOf(filter))
}

export function widenFilterToShow(filter: SeriesFilter, game: Game): SeriesFilter {
    const listing = lobbyListing(game, 'open')
    const { titleIds, seriesIds, seats, pace } = lobbyFilterOf(filter)
    const matches = (part: Partial<LobbyFilter>) =>
        listingMatches(listing, { ...NO_LOBBY_FILTER, ...part })
    return {
        ...filter,
        titleIds: matches({ titleIds, seriesIds }) ? filter.titleIds : [...titleIds, game.typeId],
        seats: matches({ seats }) ? filter.seats : undefined,
        pace: matches({ pace }) ? filter.pace : undefined
    }
}

export function filterSeriesGames(games: Game[], filter: SeriesFilter): Game[] {
    return games.filter((game) => gameMatchesFilter(game, filter))
}

export type SeatDot = { taken: boolean; endsListedCount: boolean }

export function seatDots(game: Game): SeatDot[] {
    const taken = takenSeats(game)
    return game.players.map((_, index) => ({
        taken: index < taken,
        endsListedCount: game.playerCounts?.includes(index + 1) === true
    }))
}

export function seatChoices(games: Game[]): number[] {
    return [...new Set(games.flatMap(listedPlayerCounts))].sort((a, b) => a - b)
}

const AWAITED_ENTRIES: Record<UserAwaited, LobbyEntry> = {
    answer: 'answerRequest',
    turn: 'yourTurn'
}

export function lobbyEntry(game: Game, userId: string | undefined): LobbyEntry {
    const isMine = game.players.some(
        (player) => player.userId === userId && player.status !== PlayerStatus.Open
    )
    if (game.status === GameStatus.Finished) return 'revisit'
    if (game.status === GameStatus.Started) {
        const awaited = awaitedFromUserNonHotseat(game, userId)
        if (awaited) return AWAITED_ENTRIES[awaited]
        return isMine ? 'enter' : 'watch'
    }
    if (hasPendingGameInvitation(game, userId)) return 'join'
    if (isMine) return 'joined'
    return takenSeats(game) < game.players.length ? 'join' : 'full'
}

export function winnerText(game: Game): string {
    const winners = game.players.filter((player) => game.winningPlayerIds.includes(player.id))
    return winners.length > 0
        ? winners.map((player) => player.name).join(', ')
        : m.library_table_no_winner()
}

export function optionsSummary(options: DisplayedGameOption[]): string {
    if (options.length === 0) return m.library_table_standard_options()
    if (options.length > 1) return m.library_table_option_count({ count: options.length })
    const [option] = options
    return option.enabledFlag ? option.name : `${option.name}: ${option.value}`
}

export type PanelPlayer = {
    id: string
    name: string
    note: string
    highlight?: PlayerHighlight
}

export function panelPlayers(
    game: Game,
    finalScores: Game['finalScores'] | undefined
): PanelPlayer[] {
    return playersHostFirst(game.players, game.ownerId).map((player) => ({
        id: player.id,
        name: player.name ?? '',
        note: panelNote(game, player, finalScores),
        highlight: playerHighlight(game, player.id)
    }))
}

function panelNote(game: Game, player: Player, finalScores: Game['finalScores'] | undefined) {
    if (game.status === GameStatus.Finished) {
        if (!finalScores) return ''
        return String(finalScores[player.id] ?? '—')
    }
    if (game.status === GameStatus.Started) {
        return player.userId === game.ownerId ? m.library_table_host() : ''
    }
    return playerStatusDisplay(player, game.ownerId)
}
