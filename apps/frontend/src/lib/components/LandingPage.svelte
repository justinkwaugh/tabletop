<script lang="ts">
    import { page } from '$app/state'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import {
        availableCatalogEntries,
        libraryShelfItems,
        seriesGroups
    } from '$lib/utils/libraryTitles'
    import { parseSeriesFilter, type SeriesFilter } from '$lib/utils/seriesLobby'
    import { showLobbyFilter } from '$lib/utils/lobbyNavigation'
    import LibraryShelf from '$lib/components/LibraryShelf.svelte'
    import LobbyTabs from '$lib/components/series/LobbyTabs.svelte'
    import SeriesGames from '$lib/components/series/SeriesGames.svelte'
    import RichMessage from '$lib/components/RichMessage.svelte'
    import { m } from '$lib/paraglide/messages'
    import { getLoginModal } from '$lib/stores/loginModal'
    import { ArrowRightOutline, ArrowDownOutline } from 'flowbite-svelte-icons'
    import PayItForwardFooter from '$lib/components/project/PayItForwardFooter.svelte'

    let { signedIn = false, scrollTop = $bindable(0) }: { signedIn?: boolean; scrollTop?: number } =
        $props()
    const { catalogService, authorizationService } = getAppContext()
    const openLoginModal = getLoginModal()
    void catalogService.whenReady()
    let titles = $derived(
        availableCatalogEntries(
            catalogService.entries,
            signedIn ? authorizationService.getSessionUser() : undefined
        )
    )
    let showAllGames = $state(false)
    const shelfSize = 10
    let shelfItems = $derived(libraryShelfItems(titles))
    let visibleShelfItems = $derived(
        signedIn || showAllGames ? shelfItems : shelfItems.slice(0, shelfSize)
    )
    let shelvedSeries = $derived(seriesGroups(titles))
    let filter = $derived(
        parseSeriesFilter(
            page.url.searchParams,
            titles.map((title) => title.id),
            shelvedSeries.map((group) => group.series.id)
        )
    )
    let view = $derived(signedIn ? filter.view : 'titles')
    let results: HTMLDivElement | undefined = $state()
    const tabsId = $props.id()

    function setFilter(next: SeriesFilter) {
        if (next.view !== filter.view && results) results.scrollTop = 0
        void showLobbyFilter(next, filter)
    }

    const featuredIds = ['bus', 'indonesia', 'sol']
    let featuredTitles = $derived(
        featuredIds.flatMap((id) => titles.filter((title) => title.id === id))
    )
</script>

{#snippet lineBreak()}<br />{/snippet}
{#snippet highlight(text: string)}<span>{text}</span>{/snippet}
{#snippet strong(text: string)}<strong>{text}</strong>{/snippet}
{#snippet payItForward(text: string)}<a href="/pay-it-forward">{text}</a>{/snippet}

<main class="landing collection-page" class:signed-in={signedIn}>
    {#if !signedIn}
        <section class="hero" aria-labelledby="welcome-heading">
            <div class="introduction">
                <h1 id="welcome-heading">
                    <RichMessage
                        parts={m.content_landing_welcome.parts()}
                        markup={{ br: lineBreak, highlight }}
                    />
                </h1>
                <p class="intro-copy">
                    <RichMessage
                        parts={m.content_landing_intro.parts()}
                        markup={{ br: lineBreak }}
                    />
                </p>
                <div class="actions">
                    <button class="primary-action" onclick={() => openLoginModal()}>
                        {m.content_landing_take_a_seat()}
                        <ArrowRightOutline class="h-5 w-5" />
                    </button>
                    <a class="browse-action" href="#games">
                        {m.content_landing_explore_games()}
                        <ArrowDownOutline class="h-4 w-4" />
                    </a>
                </div>
                <p class="small-print">
                    <RichMessage
                        parts={m.content_landing_small_print.parts()}
                        markup={{ strong, payItForward }}
                    />
                </p>
            </div>

            <div class="showcase" aria-hidden="true">
                <div class="table-ring"></div>
                {#each featuredTitles as title (title.id)}
                    <div class="featured-cover" data-game={title.id}>
                        <img src={title.thumbnailUrl} alt="" fetchpriority="high" />
                    </div>
                {/each}
            </div>
        </section>
    {/if}

    <section
        id="games"
        class="games"
        aria-labelledby="games-heading"
        aria-busy={catalogService.loading}
    >
        <div class="collection-content">
            <div class="section-heading collection-header">
                <div>
                    <svelte:element
                        this={signedIn ? 'h1' : 'h2'}
                        id="games-heading"
                        class="collection-heading"
                    >
                        {signedIn
                            ? m.content_landing_heading_signed_in()
                            : m.content_landing_heading()}
                    </svelte:element>
                </div>
                {#if !catalogService.loading && titles.length > 0 && view === 'titles'}
                    <span class="library-note" aria-live="polite"
                        >{m.content_landing_library_count({ count: titles.length })}</span
                    >
                {/if}
            </div>

            {#if signedIn && titles.length > 0}
                <LobbyTabs
                    id={tabsId}
                    label={m.content_landing_heading_signed_in()}
                    {view}
                    titleCount={titles.length}
                    onselect={(view) => setFilter({ ...filter, view })}
                />
            {/if}

            <div
                bind:this={results}
                id={signedIn ? `${tabsId}-panel` : undefined}
                class="library-results"
                role={signedIn ? 'tabpanel' : undefined}
                aria-labelledby={signedIn ? `${tabsId}-${view}` : undefined}
                onscroll={(event) => (scrollTop = event.currentTarget.scrollTop)}
                {@attach (element) => {
                    element.scrollTop = scrollTop
                }}
            >
                {#if catalogService.loading}
                    <p role="status" class="library-status">{m.content_landing_loading()}</p>
                {:else if titles.length === 0}
                    <p role="status" class="library-status">
                        {m.content_landing_load_failed()}
                    </p>
                {:else if view !== 'titles'}
                    <SeriesGames
                        scope={{ kind: 'site' }}
                        {titles}
                        seriesGroups={shelvedSeries}
                        {filter}
                        onfilter={setFilter}
                    />
                {:else}
                    <LibraryShelf id="game-shelf" items={visibleShelfItems} {signedIn} />
                    {#if !signedIn && shelfItems.length > shelfSize}
                        <button
                            class="expand-shelf"
                            aria-expanded={showAllGames}
                            aria-controls="game-shelf"
                            onclick={() => (showAllGames = !showAllGames)}
                        >
                            {showAllGames
                                ? m.content_landing_show_fewer()
                                : m.content_landing_see_all({ count: titles.length })}
                            <ArrowDownOutline
                                class={showAllGames ? 'h-4 w-4 rotate-180' : 'h-4 w-4'}
                            />
                        </button>
                    {/if}
                    {#if signedIn}
                        <PayItForwardFooter />
                    {/if}
                {/if}
            </div>
        </div>
    </section>
</main>

<style>
    @media (prefers-reduced-motion: no-preference) {
        :global(html:has(.landing)) {
            scroll-behavior: smooth;
        }
    }

    .landing {
        color: var(--color-gray-200);
    }
    .landing:not(.signed-in) {
        padding-top: 0;
    }

    .hero {
        font-family: 'Inter', sans-serif;
        display: grid;
        grid-template-columns: 1fr 1fr;
        align-items: center;
        gap: 24px;
        padding: 32px 40px 12px 0;
    }

    .hero h1 {
        margin: 20px 0 32px;
        font-size: clamp(48px, 5.6vw, 76px);
        font-weight: 750;
        letter-spacing: -0.02em;
        line-height: 1.04;
    }

    .hero h1 span {
        color: #6496df;
    }

    .intro-copy {
        color: var(--color-gray-400);
        font-size: 16px;
        line-height: 1.7;
    }

    .actions {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 24px;
        margin-top: 28px;
    }

    .primary-action,
    .browse-action {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 12px;
        min-height: 48px;
        font-size: 14px;
        font-weight: 600;
    }

    @media (min-width: 701px) and (max-width: 1000px) {
        .browse-action {
            display: none;
        }
    }

    .primary-action {
        cursor: pointer;
        padding: 0 22px;
        border: 1px solid var(--color-blue-500);
        border-radius: 8px;
        background: var(--color-blue-600);
        color: white;
        box-shadow: 0 5px 24px #2563eb20;
    }

    .primary-action:hover {
        background: var(--color-blue-700);
    }

    .browse-action:hover {
        color: var(--color-blue-300);
    }

    a:focus-visible,
    button:focus-visible {
        outline: 2px solid var(--color-blue-300);
        outline-offset: 6px;
        border-radius: 6px;
    }

    .small-print {
        margin-top: 32px;
        color: var(--color-gray-400);
        font-size: 11px;
    }
    .small-print a {
        color: var(--color-blue-300);
    }
    .small-print a:hover {
        text-decoration: underline;
        text-underline-offset: 3px;
    }

    .showcase {
        position: relative;
        height: 370px;
        isolation: isolate;
    }

    .showcase::before {
        content: '';
        position: absolute;
        inset: -40px -20px;
        background: radial-gradient(ellipse, #427ac725, transparent 68%);
        z-index: -1;
    }

    .table-ring {
        position: absolute;
        inset: 16px 10%;
        border: 1px solid #427ac726;
        border-radius: 50%;
        transform: rotate(-20deg);
    }

    .table-ring::after {
        content: '';
        position: absolute;
        inset: 24px -20px;
        border: 1px solid #427ac714;
        border-radius: 50%;
    }

    .featured-cover {
        position: absolute;
        width: 43%;
        top: 23%;
        filter: drop-shadow(0 20px 18px #0009);
    }

    .featured-cover img {
        display: block;
        width: 100%;
        height: auto;
        border-radius: 5px;
        border: 1px solid #ffffff26;
    }

    .featured-cover[data-game='bus'] {
        width: 50%;
        left: -3%;
        top: 30%;
        transform: rotate(-16deg);
    }

    .featured-cover[data-game='indonesia'] {
        width: 50%;
        left: 27%;
        top: 4%;
        z-index: 2;
        transform: rotate(3deg);
    }

    .featured-cover[data-game='sol'] {
        right: -1%;
        top: 39%;
        z-index: 3;
        transform: rotate(17deg);
    }

    .collection-content {
        view-transition-name: game-collection;
    }
    .games {
        padding-top: 32px;
        padding-bottom: 48px;
        border-top: 1px solid var(--color-gray-700);
        scroll-margin-top: 24px;
    }

    .landing.signed-in {
        height: calc(100dvh - var(--app-navbar-height, 0px) - var(--app-banner-height, 0px));
    }
    .signed-in .games {
        display: flex;
        flex-direction: column;
        height: 100%;
        border-top: 0;
        padding-top: 0;
        padding-bottom: 0;
    }
    .signed-in .collection-content {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
    }
    .signed-in .library-results {
        /* Contains sr-only text, which would otherwise extend the page past this scroller. */
        position: relative;
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior-y: contain;
        margin: -4px -16px 0 -4px;
        padding: 4px 16px 48px 4px;
    }
    .section-heading {
        flex-shrink: 0;
        padding-bottom: 8px;
        display: flex;
        align-items: end;
        justify-content: space-between;
        gap: 16px;
    }
    .library-note {
        text-align: right;
        flex-shrink: 0;
        padding-bottom: 4px;
        color: var(--color-gray-400);
        font-size: 13px;
    }

    .library-status {
        padding: 48px 0;
        color: var(--color-gray-400);
    }

    .expand-shelf {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 12px;
        min-height: 48px;
        margin: 32px auto 0;
        padding: 0 22px;
        border: 1px solid var(--color-gray-600);
        border-radius: 8px;
        color: var(--color-gray-200);
        font-size: 14px;
        cursor: pointer;
    }

    .expand-shelf:hover {
        background: var(--color-gray-800);
        border-color: var(--color-blue-400);
    }

    @media (max-width: 1000px) {
        .showcase {
            height: 300px;
        }
        .actions {
            gap: 16px;
        }
    }

    @media (max-width: 700px) {
        .hero {
            grid-template-columns: 1fr;
            padding-right: 0;
            gap: 12px;
        }
        .introduction {
            text-align: center;
        }
        .hero h1 {
            font-size: clamp(42px, 11.5vw, 60px);
        }
        .intro-copy {
            font-size: 15px;
        }
        .actions {
            justify-content: center;
            gap: 10px 20px;
            margin-top: 24px;
        }
        .small-print {
            font-size: 10px;
        }
        .showcase {
            display: none;
        }
        .section-heading {
            align-items: start;
        }
        .library-note {
            max-width: 96px;
        }
    }
</style>
