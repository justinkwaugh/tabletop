<script lang="ts">
    import { page } from '$app/state'
    import BackLink from '$lib/components/BackLink.svelte'
    import LibraryShelf from '$lib/components/LibraryShelf.svelte'
    import LobbyTabs from '$lib/components/series/LobbyTabs.svelte'
    import SeriesGames from '$lib/components/series/SeriesGames.svelte'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import { availableSeriesEntries, libraryUrl, titleShelfItems } from '$lib/utils/libraryTitles'
    import { parseSeriesFilter, seriesPageView, type SeriesFilter } from '$lib/utils/seriesLobby'
    import { showLobbyFilter } from '$lib/utils/lobbyNavigation'
    import { m } from '$lib/paraglide/messages'

    let { data } = $props()
    const { authorizationService, catalogService } = getAppContext()
    const user = $derived(authorizationService.getSessionUser())
    const titles = $derived(availableSeriesEntries(catalogService.entries, data.series, user))
    const filter = $derived(
        parseSeriesFilter(
            page.url.searchParams,
            titles.map((title) => title.id)
        )
    )
    const { tabbed, view } = $derived(seriesPageView(data.series, user !== undefined, filter))
    const tabsId = $props.id()

    function setFilter(next: SeriesFilter) {
        void showLobbyFilter(next, filter)
    }
</script>

<svelte:head>
    <title>{m.library_series_page_title({ name: data.series.name })}</title>
</svelte:head>

<main class="series-page collection-page">
    <BackLink href={libraryUrl(user)} label={m.library_all_games()} />
    <div class="series-heading">
        <h1 class="collection-heading">{data.series.name}</h1>
        {#if titles.length > 0 && view === 'titles'}
            <span class="series-count">{m.title_count({ count: titles.length })}</span>
        {/if}
    </div>
    <p class="series-description">{data.series.description()}</p>
    {#if titles.length === 0}
        <p role="status" class="series-status">
            {m.library_series_shelf_load_failed()}
        </p>
    {:else}
        {#if tabbed}
            <LobbyTabs
                id={tabsId}
                label={data.series.name}
                {view}
                titleCount={titles.length}
                onselect={(view) => setFilter({ ...filter, view })}
            />
        {/if}
        <div
            id={`${tabsId}-panel`}
            role={tabbed ? 'tabpanel' : undefined}
            aria-labelledby={tabbed ? `${tabsId}-${view}` : undefined}
        >
            {#if view === 'titles'}
                <LibraryShelf items={titleShelfItems(titles)} signedIn={user !== undefined} />
            {:else}
                <SeriesGames
                    scope={{ kind: 'series', seriesId: data.series.id }}
                    {titles}
                    {filter}
                    onfilter={setFilter}
                />
            {/if}
        </div>
    {/if}
</main>

<style>
    .series-page {
        padding-bottom: 48px;
        color: var(--color-gray-200);
    }
    .series-heading {
        display: flex;
        align-items: end;
        justify-content: space-between;
        gap: 16px;
        margin-top: 16px;
    }
    .series-count {
        flex-shrink: 0;
        padding-bottom: 4px;
        color: var(--color-gray-400);
        font-size: 13px;
    }
    .series-status {
        padding: 48px 0;
        color: var(--color-gray-400);
    }
    .series-description {
        max-width: 640px;
        margin: 8px 0 28px;
        color: var(--color-gray-400);
        font-size: 15px;
        line-height: 1.5;
    }
    @media (max-width: 640px) {
        .series-description {
            margin-bottom: 20px;
            font-size: 14px;
        }
    }
</style>
