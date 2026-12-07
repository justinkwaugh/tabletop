<script lang="ts">
    import { onMount, untrack } from 'svelte'
    import { CheckOutline, PlusOutline } from 'flowbite-svelte-icons'
    import {
        isListedOpenGame,
        LOBBY_PAGE_SIZE,
        type Game,
        type GameCatalogEntry,
        mergeSeatChoices,
        type LobbyFilter,
        type LobbyPage,
        type LobbyScope,
        type LobbySummary,
        type PagedLobbyList
    } from '@tabletop/common'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import TitleSection from '$lib/components/TitleSection.svelte'
    import SeriesGameTable from './SeriesGameTable.svelte'
    import SeriesTitlePicker from './SeriesTitlePicker.svelte'
    import CreateGameModal from '$lib/components/CreateGameModal.svelte'
    import RichMessage from '$lib/components/RichMessage.svelte'
    import { m } from '$lib/paraglide/messages'
    import type { SeriesGroup } from '$lib/utils/libraryTitles'
    import { activityLoadFailure } from '$lib/utils/activityLoad'
    import { LatestRequest } from '$lib/utils/latestRequest'
    import {
        filterSeriesGames,
        gameMatchesFilter,
        lobbyFilterOf,
        PACE_FILTERS,
        paceFilterOf,
        seatChoices,
        titleGameCounts,
        widenFilterToShow,
        type SeriesFilter
    } from '$lib/utils/seriesLobby'

    type LoadState = 'loading' | 'ready' | 'error' | 'unavailable'

    type ShownPage = LobbyPage & { list: PagedLobbyList }

    let {
        scope,
        titles,
        seriesGroups,
        filter,
        onfilter
    }: {
        scope: LobbyScope
        titles: GameCatalogEntry[]
        seriesGroups?: SeriesGroup[]
        filter: SeriesFilter
        onfilter: (filter: SeriesFilter) => void
    } = $props()
    const { gameService, libraryService } = getAppContext()

    let summaryState = $state<LoadState>('loading')
    let summary = $state<LobbySummary>()
    let pageState = $state<LoadState>('loading')
    let page = $state<ShownPage>()
    let moreState = $state<LoadState>('ready')
    let creating = $state(false)
    let createdGame = $state<Game>()
    const summaryRequests = new LatestRequest()
    const pageRequests = new LatestRequest()

    const titleIds = $derived(titles.map((title) => title.id))
    const titlesById = $derived(new Map(titles.map((title) => [title.id, title])))
    const open = $derived(
        titleIds
            .flatMap((titleId) => gameService.openGamesByTitleId.get(titleId) ?? [])
            .toSorted((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    )
    const counts = $derived(titleGameCounts(open, summary?.inProgressCounts ?? {}))
    const pagedList = $derived<PagedLobbyList>(filter.view === 'lobby' ? 'inProgress' : 'finished')
    const lobbyFilter = $derived(lobbyFilterOf(filter))
    const seatOptions = $derived(
        filter.view === 'lobby'
            ? mergeSeatChoices([seatChoices(open), summary?.seats.inProgress ?? []])
            : (summary?.seats.finished ?? [])
    )
    const visibleOpen = $derived(filterSeriesGames(open, filter))
    const creatableTitles = $derived(
        titles
            .map((entry) => libraryService.getTitle(entry.id))
            .filter((title) => title !== undefined)
    )
    const createdNote = $derived.by(() => {
        if (!createdGame) return undefined
        if (!isListedOpenGame(createdGame)) return 'unlisted'
        return visibleOpen.some((game) => game.id === createdGame?.id) ? 'listed' : undefined
    })

    // A refresh that fails keeps the summary already shown.
    async function loadSummary() {
        const isLatest = summaryRequests.begin()
        try {
            const loaded = await gameService.loadLobbySummary(scope, titleIds)
            if (!isLatest()) return
            summary = loaded
            summaryState = 'ready'
        } catch (error) {
            if (isLatest() && !summary) summaryState = activityLoadFailure(error)
        }
    }

    function fetchPage(list: PagedLobbyList, pageFilter: LobbyFilter, after?: string) {
        return gameService.loadLobbyPage(scope, list, {
            filter: pageFilter,
            ...(after ? { after } : {}),
            limit: LOBBY_PAGE_SIZE
        })
    }

    async function loadPage(list: PagedLobbyList, pageFilter: LobbyFilter) {
        const isLatest = pageRequests.begin()
        pageState = 'loading'
        moreState = 'ready'
        try {
            const loaded = await fetchPage(list, pageFilter)
            if (!isLatest()) return
            page = { list, ...loaded }
            pageState = 'ready'
        } catch (error) {
            if (isLatest()) pageState = activityLoadFailure(error)
        }
    }

    async function loadMore() {
        const shown = page
        if (!shown?.next || moreState === 'loading') return
        const isLatest = pageRequests.begin()
        moreState = 'loading'
        try {
            const loaded = await fetchPage(shown.list, lobbyFilter, shown.next)
            if (!isLatest()) return
            const shownIds = new Set(shown.games.map((game) => game.id))
            page = {
                ...loaded,
                list: shown.list,
                games: [...shown.games, ...loaded.games.filter((game) => !shownIds.has(game.id))]
            }
            moreState = 'ready'
        } catch (error) {
            if (isLatest()) moreState = activityLoadFailure(error)
        }
    }

    function retry() {
        if (summaryState !== 'ready') void loadSummary()
        if (pageState !== 'ready') void loadPage(pagedList, lobbyFilter)
    }

    function changeFilter(next: Partial<SeriesFilter>) {
        onfilter({ ...filter, ...next })
    }

    function changePace(value: string) {
        changeFilter({ pace: paceFilterOf(value) })
    }

    function startGame() {
        void libraryService.whenReady()
        creating = true
    }

    function onCreated(game: Game) {
        createdGame = game
        if (isListedOpenGame(game) && !gameMatchesFilter(game, filter)) {
            onfilter(widenFilterToShow(filter, game))
        }
    }

    // Keyed by value, so a new filter object with the same choices loads nothing. The summary is
    // asked for again too, so the picker's counts move with the lists; unchanged, it costs a 304.
    const pageKey = $derived(JSON.stringify([pagedList, lobbyFilter]))
    $effect(() => {
        void pageKey
        untrack(() => {
            void loadPage(pagedList, lobbyFilter)
            void loadSummary()
        })
    })

    onMount(() => () => {
        summaryRequests.cancel()
        pageRequests.cancel()
    })

    const loadState = $derived<LoadState>(
        summaryState === 'ready' && page !== undefined
            ? 'ready'
            : ([summaryState, pageState].find(
                  (state) => state === 'error' || state === 'unavailable'
              ) ?? 'loading')
    )
    const current = $derived(page?.list === pagedList ? page : undefined)
    const pageFailed = $derived(isFailure(pageState))
    const moreFailed = $derived(isFailure(moreState))
    const refreshing = $derived(pageState === 'loading' && current !== undefined)
    const remaining = $derived(current ? current.total - current.games.length : 0)

    function isFailure(state: LoadState): boolean {
        return state === 'error' || state === 'unavailable'
    }
</script>

<div class="filters">
    <SeriesTitlePicker
        {titles}
        {seriesGroups}
        {counts}
        selection={filter}
        onchange={(selection) => changeFilter(selection)}
    />
    <div class="filter-end">
        {#if seatOptions.length > 1 || filter.seats !== undefined}
            <div class="players" role="group" aria-label={m.library_series_players()}>
                <span class="players-label" aria-hidden="true">{m.library_series_players()}</span>
                <div class="segments">
                    <button
                        aria-pressed={filter.seats === undefined}
                        onclick={() => changeFilter({ seats: undefined })}
                        >{m.library_series_any()}</button
                    >
                    {#each seatOptions as seats (seats)}
                        <button
                            aria-pressed={filter.seats === seats}
                            aria-label={m.player_count({ count: seats })}
                            onclick={() => changeFilter({ seats })}>{seats}</button
                        >
                    {/each}
                </div>
            </div>
        {/if}
        {#if filter.view === 'lobby'}
            <label class="pace">
                <span class="players-label">{m.library_series_pace()}</span>
                <select
                    value={filter.pace ?? ''}
                    onchange={(event) => changePace(event.currentTarget.value)}
                >
                    <option value="">{m.library_series_any()}</option>
                    {#each PACE_FILTERS as option (option.pace)}
                        <option value={option.pace}>{option.label()}</option>
                    {/each}
                </select>
            </label>
        {/if}
        {#if filter.view === 'lobby'}
            <button class="start" onclick={startGame}
                ><PlusOutline class="h-4 w-4" />{m.library_start_game()}</button
            >
        {/if}
    </div>
</div>

<CreateGameModal
    bind:open={creating}
    titles={creatableTitles}
    {counts}
    initialTitleId={filter.titleIds.length === 1 && filter.seriesIds.length === 0
        ? filter.titleIds[0]
        : undefined}
    oncreated={onCreated}
/>

{#snippet moreCount(text: string)}<span class="more-count">{text}</span>{/snippet}
{#snippet createdName(text: string)}<b>{text}</b>{/snippet}
{#snippet dashboardLink(text: string)}<a href="/dashboard">{text}</a>{/snippet}

{#snippet failureMessage(state: LoadState)}
    {state === 'unavailable' ? m.library_games_unavailable() : m.library_games_load_failed()}
{/snippet}

{#snippet pagedGames(kind: PagedLobbyList, label: string, empty: string)}
    {#if pageFailed}
        <div class="empty compact" role="alert">
            <p>{@render failureMessage(pageState)}</p>
            <button onclick={retry}>{m.try_again()}</button>
        </div>
    {:else if !current}
        <p class="empty compact" role="status">{m.library_loading_games()}</p>
    {:else if current.games.length > 0}
        <div class="paged" class:refreshing aria-busy={refreshing}>
            <SeriesGameTable {kind} games={current.games} {titlesById} {label} />
        </div>
        {#if moreFailed}
            <div class="empty compact more-failed" role="alert">
                <p>{@render failureMessage(moreState)}</p>
                <button onclick={loadMore}>{m.try_again()}</button>
            </div>
        {:else if current.next && remaining > 0}
            <button class="more" disabled={moreState === 'loading' || refreshing} onclick={loadMore}
                ><RichMessage
                    parts={m.library_series_show_more.parts({ count: remaining })}
                    markup={{ count: moreCount }}
                /></button
            >
        {/if}
    {:else}
        <p class="empty compact">{empty}</p>
    {/if}
{/snippet}

{#if loadState === 'loading'}
    <p class="empty" role="status">{m.library_loading_games()}</p>
{:else if loadState !== 'ready'}
    <div class="empty" role="alert">
        <p>{@render failureMessage(loadState)}</p>
        <button onclick={retry}>{m.try_again()}</button>
    </div>
{:else if filter.view === 'lobby'}
    {#if createdGame && createdNote}
        <p class="created" role="status">
            <CheckOutline class="h-4 w-4 shrink-0" />
            <span>
                {#if createdNote === 'listed'}
                    <RichMessage
                        parts={m.library_series_created_listed.parts({ name: createdGame.name })}
                        markup={{ game: createdName }}
                    />
                {:else}
                    <RichMessage
                        parts={m.library_series_created_unlisted.parts({ name: createdGame.name })}
                        markup={{ game: createdName, dashboard: dashboardLink }}
                    />
                {/if}
            </span>
        </p>
    {/if}
    <div class="sections">
        <TitleSection title={m.library_series_looking_for_players()} count={visibleOpen.length}>
            {#if visibleOpen.length > 0}
                <SeriesGameTable
                    kind="open"
                    games={visibleOpen}
                    {titlesById}
                    label={m.library_series_looking_for_players_label()}
                    highlightId={createdGame?.id}
                />
            {:else}
                <div class="empty compact">
                    <p>{m.library_series_no_open_match()}</p>
                    <button onclick={startGame}>{m.library_start_game_arrow()}</button>
                </div>
            {/if}
        </TitleSection>
        <TitleSection title={m.library_in_progress()} count={current?.total}>
            {@render pagedGames(
                'inProgress',
                m.library_series_in_progress_label(),
                m.library_series_no_in_progress_match()
            )}
        </TitleSection>
    </div>
{:else}
    <TitleSection title={m.library_recently_finished()} count={current?.total}>
        {@render pagedGames(
            'finished',
            m.library_series_recently_finished_label(),
            m.library_series_no_finished_match()
        )}
    </TitleSection>
{/if}

<style>
    .filters {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 10px;
        margin-bottom: 24px;
    }
    .filter-end {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 10px;
        margin-left: auto;
    }
    .players,
    .pace {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .pace select {
        min-height: 32px;
        padding: 0 32px 0 10px;
        border: 1px solid var(--color-gray-700);
        border-radius: 8px;
        background-color: transparent;
        color: var(--color-gray-300);
        font-size: 12px;
    }
    .pace select:focus-visible {
        outline: 2px solid var(--color-blue-300);
        outline-offset: -2px;
    }
    .start {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-height: 32px;
        padding: 0 14px;
        border-radius: 8px;
        background: var(--color-blue-600);
        color: white;
        font-size: 13px;
        font-weight: 500;
    }
    .start:hover {
        background: var(--color-blue-700);
    }
    .created {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 24px;
        padding: 12px 16px;
        border: 1px solid var(--color-green-800);
        border-radius: 10px;
        background: #064e3b55;
        color: var(--color-green-200);
        font-size: 14px;
    }
    .created b {
        font-weight: 600;
    }
    .created a {
        text-decoration: underline;
    }
    .players-label {
        color: var(--color-gray-500);
        font-size: 12px;
    }
    .segments {
        display: inline-flex;
        overflow: hidden;
        border: 1px solid var(--color-gray-700);
        border-radius: 8px;
    }
    .segments button {
        min-width: 32px;
        min-height: 30px;
        padding: 0 10px;
        border-right: 1px solid var(--color-gray-700);
        color: var(--color-gray-400);
        font-size: 12px;
    }
    .segments button:last-child {
        border-right: 0;
    }
    .segments button[aria-pressed='true'] {
        background: var(--color-gray-700);
        color: var(--color-gray-100);
    }
    .start:focus-visible,
    .segments button:focus-visible,
    .more:focus-visible,
    .empty button:focus-visible {
        outline: 2px solid var(--color-blue-300);
        outline-offset: -2px;
    }
    .sections {
        display: grid;
        gap: 40px;
    }
    .empty {
        padding: 28px;
        border: 1px solid var(--color-gray-800);
        border-radius: 12px;
        background: #1e293b40;
        color: var(--color-gray-400);
        font-size: 14px;
        line-height: 1.6;
    }
    .empty.compact {
        padding: 18px 20px;
    }
    .empty button {
        margin-top: 14px;
        color: var(--color-blue-300);
        font-weight: 500;
    }
    .more {
        display: block;
        margin: 14px 0 0 auto;
        color: var(--color-blue-300);
        font-size: 14px;
        font-weight: 500;
    }
    .more:hover:not(:disabled) {
        text-decoration: underline;
    }
    .more-failed {
        margin-top: 14px;
    }
    .more:disabled {
        opacity: 0.6;
    }
    .paged {
        transition: opacity 150ms;
    }
    .paged.refreshing {
        opacity: 0.55;
    }
    .more-count {
        margin-left: 4px;
        color: var(--color-gray-500);
        font-size: 12px;
        font-weight: 400;
    }
    @media (max-width: 640px) {
        .filters {
            margin-bottom: 16px;
        }
        .filter-end {
            margin-left: 0;
            width: 100%;
        }
        .start {
            width: 100%;
            min-height: 40px;
            font-size: 14px;
        }
        .sections {
            gap: 28px;
        }
    }
</style>
