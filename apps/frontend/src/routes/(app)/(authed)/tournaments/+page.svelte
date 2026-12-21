<script lang="ts">
    import { nextTabIndex } from '$lib/utils/tabNavigation'
    import { everyCompetition, listenForCompetitionChanges } from '$lib/services/competitionUpdates'
    import { LatestRequest } from '$lib/utils/latestRequest'
    import CompetitionHeading from '$lib/components/CompetitionHeading.svelte'
    import { onMount } from 'svelte'
    import { goto } from '$app/navigation'
    import TournamentForm from '$lib/components/tournaments/TournamentForm.svelte'
    import { Hr, Dropdown, DropdownGroup, DropdownItem, Modal } from 'flowbite-svelte'
    import { Role, type Tournament, type TournamentListQuery } from '@tabletop/common'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import { gameCardOptions } from '$lib/utils/gameOptions'
    import {
        tournamentRosterText,
        tournamentTag,
        tournamentTagTitle,
        tournamentSummaryText,
        tournamentStatusText,
        tournamentStatusColor
    } from '$lib/utils/tournamentPresentation'
    import { m } from '$lib/paraglide/messages'
    import RichMessage from '$lib/components/RichMessage.svelte'

    let { data } = $props()
    const { api, authorizationService, catalogService, libraryService, notificationService } =
        getAppContext()
    let isAdmin = $derived(authorizationService.getSessionUser()?.roles.includes(Role.Admin))
    let scope = $state<TournamentListQuery['scope']>('mine')
    let chooseInitialScope = true
    let titleId = $derived(data.titleId)
    let gameMenuOpen = $state(false)
    let creating = $state(false)
    let titles = $derived.by(() => {
        const user = authorizationService.getSessionUser()
        return user ? catalogService.getEntries(user) : []
    })
    $effect(() => {
        libraryService.preloadTitles(tournaments.map((tournament) => tournament.rules.titleId))
    })
    const selectedTabClasses: Record<TournamentListQuery['scope'], string> = {
        mine: 'border-orange-500 text-orange-700 dark:text-orange-400',
        open: 'border-green-500 text-green-700 dark:text-green-400',
        inProgress: 'border-blue-500 text-blue-700 dark:text-blue-400',
        finished: 'border-red-500 text-red-700 dark:text-red-400',
        draft: 'border-red-500 text-red-700 dark:text-red-400'
    }
    const standardTabs: { scope: TournamentListQuery['scope']; label: () => string }[] = [
        { scope: 'mine', label: m.tournaments_tab_mine },
        { scope: 'open', label: m.tournaments_tab_open },
        { scope: 'inProgress', label: m.tournaments_tab_in_progress },
        { scope: 'finished', label: m.tournaments_tab_completed }
    ]
    let tabs = $derived(
        isAdmin
            ? [...standardTabs, { scope: 'draft' as const, label: m.tournaments_tab_drafts }]
            : standardTabs
    )
    let tournaments = $state<Tournament[]>([])
    let cursor = $state<string>()
    let pageStart: string | undefined
    let busy = $state(true)
    let error = $state('')
    const requests = new LatestRequest()
    let now = $state(Date.now())
    let emptyText = $derived(
        titleId
            ? m.tournaments_empty_title_filter()
            : scope === 'mine'
              ? m.tournaments_empty_mine()
              : scope === 'open'
                ? m.tournaments_empty_open()
                : scope === 'inProgress'
                  ? m.tournaments_empty_in_progress()
                  : scope === 'finished'
                    ? m.tournaments_empty_finished()
                    : m.tournaments_empty_drafts()
    )

    async function refresh(after = pageStart) {
        const current = requests.begin()
        if (after !== pageStart) {
            tournaments = []
            cursor = undefined
        }
        pageStart = after
        busy = true
        error = ''
        try {
            let result = await api.listTournaments({ scope, after, titleId: titleId || undefined })
            if (!current()) return
            if (chooseInitialScope) {
                chooseInitialScope = false
                if (!result.tournaments.length) {
                    scope = 'open'
                    result = await api.listTournaments({ scope, titleId: titleId || undefined })
                    if (!current()) return
                }
            }
            tournaments = result.tournaments
            cursor = result.nextCursor
        } catch (failure) {
            if (current())
                error =
                    failure instanceof Error ? failure.message : m.tournaments_list_load_failed()
        } finally {
            if (current()) busy = false
        }
    }

    function selectTab(selected: TournamentListQuery['scope']) {
        chooseInitialScope = false
        if (selected === scope) return
        scope = selected
        resetResults()
    }

    function resetResults() {
        chooseInitialScope = false
        tournaments = []
        pageStart = undefined
        cursor = undefined
        void refresh()
    }

    function moveTab(event: KeyboardEvent, index: number) {
        const next = nextTabIndex(event.key, index, tabs.length)
        if (next === undefined) return
        event.preventDefault()
        selectTab(tabs[next].scope)
        document.getElementById(`tournament-tab-${scope}`)?.focus()
    }

    onMount(() => {
        const clock = setInterval(() => {
            now = Date.now()
        }, 1000)
        const unsubscribe = listenForCompetitionChanges(notificationService, () => refresh(), {
            tournament: everyCompetition
        })
        void refresh()
        return () => {
            clearInterval(clock)
            requests.cancel()
            unsubscribe()
        }
    })
</script>

{#snippet emphasis(text: string)}<span class="font-medium">{text}</span>{/snippet}

<svelte:head><title>{m.tournaments_page_title()}</title></svelte:head>
<main class="collection-page pb-10 text-gray-900 dark:text-gray-100">
    <header class="collection-header flex items-center gap-3">
        <CompetitionHeading current="tournaments" />
        {#if isAdmin}
            <button
                onclick={() => (creating = true)}
                aria-label={m.tournaments_create_tournament()}
                title={m.tournaments_create_tournament()}
                class="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition-colors hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
            >
                <svg
                    aria-hidden="true"
                    class="size-5"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    ><path d="M10 4v12M4 10h12" stroke-linecap="round"></path></svg
                >
            </button>
        {/if}
    </header>
    <div
        class="flex flex-wrap items-start justify-between gap-x-5 gap-y-3 border-b border-gray-200 dark:border-gray-700/60"
    >
        <div
            role="tablist"
            aria-label={m.tournaments_heading_tournaments()}
            class="collection-tabs order-2 w-full sm:order-1 sm:w-auto"
        >
            {#each tabs as tab, index (tab.scope)}
                <button
                    role="tab"
                    id={`tournament-tab-${tab.scope}`}
                    aria-selected={scope === tab.scope}
                    aria-controls="tournament-results"
                    tabindex={scope === tab.scope ? 0 : -1}
                    onclick={() => selectTab(tab.scope)}
                    onkeydown={(event) => moveTab(event, index)}
                    class="collection-tab {scope === tab.scope
                        ? selectedTabClasses[tab.scope]
                        : 'border-transparent text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100'}"
                    >{tab.label()}</button
                >
            {/each}
        </div>
        <button
            id="tournament-game-filter"
            type="button"
            aria-label={m.tournaments_filter_by_game()}
            aria-expanded={gameMenuOpen}
            class="order-1 flex w-full items-center justify-between gap-3 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 sm:order-2 sm:w-52"
        >
            <span class="truncate"
                >{titles.find((title) => title.id === titleId)?.metadata.name ??
                    m.tournaments_all_games()}</span
            >
            <svg
                class="size-3 shrink-0"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                aria-hidden="true"
                ><path d="m4 6 4 4 4-4" stroke-linecap="round" stroke-linejoin="round"></path></svg
            >
        </button>
        <Dropdown
            triggeredBy="#tournament-game-filter"
            bind:isOpen={gameMenuOpen}
            placement="bottom-end"
            class="max-h-80 w-60 overflow-y-auto"
        >
            <DropdownGroup class="py-1">
                {#each [{ id: '', name: m.tournaments_all_games() }, ...titles.map( (title) => ({ id: title.id, name: title.metadata.name }) )] as option (option.id)}
                    <DropdownItem
                        class="flex w-full items-center justify-between gap-3 text-left text-xs"
                        onclick={() => {
                            titleId = option.id
                            gameMenuOpen = false
                            resetResults()
                        }}
                    >
                        {option.name}<span aria-hidden="true"
                            >{titleId === option.id ? '✓' : ''}</span
                        >
                    </DropdownItem>
                {/each}
            </DropdownGroup>
        </Dropdown>
    </div>
    <div
        id="tournament-results"
        role="tabpanel"
        tabindex="0"
        aria-labelledby={`tournament-tab-${scope}`}
        aria-busy={busy}
        class="pt-5"
    >
        {#if error}<p role="alert" class="mb-4 text-sm text-red-600 dark:text-red-300">
                {error}
            </p>{/if}
        {#if busy && !tournaments.length}
            <div class="pending-results flex justify-center py-10" role="status">
                <span class="sr-only">{m.tournaments_loading()}</span>
                <span
                    aria-hidden="true"
                    class="size-5 animate-spin rounded-full border-2 border-gray-300 border-t-gray-600 dark:border-gray-700 dark:border-t-gray-400 motion-reduce:animate-none"
                ></span>
            </div>
        {/if}
        {#if !busy && !error && !tournaments.length}
            <div class="rounded-xl bg-gray-50 px-6 py-14 text-center dark:bg-gray-800/30">
                <p class="text-sm text-gray-500 dark:text-gray-400">{emptyText}</p>
                {#if scope === 'mine'}<button
                        onclick={() => selectTab('open')}
                        class="mt-3 text-sm font-medium text-blue-600 hover:text-blue-500 dark:text-blue-400"
                        >{m.tournaments_explore_open()}</button
                    >{/if}
            </div>
        {/if}
        <div class="columns-1 gap-3 sm:columns-2">
            {#each tournaments as tournament (tournament.id)}
                {@const thumbnail = catalogService.getThumbnailForTitle(tournament.rules.titleId)}
                {@const options = gameCardOptions(
                    tournament.rules.gameConfig,
                    libraryService.getTitle(tournament.rules.titleId)?.info.configurator ?? []
                )}
                <a
                    href={`/tournaments/${tournament.id}`}
                    class="mb-3 flex break-inside-avoid flex-col overflow-hidden rounded-md border-4 border-gray-200 bg-white p-3 shadow-none transition-colors hover:border-blue-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 dark:border-gray-800 dark:bg-gray-800 dark:hover:border-blue-500/70"
                >
                    <div class="mb-2 flex items-center justify-between gap-3 text-xs">
                        <span
                            class="inline-flex items-center gap-1.5 {tournamentStatusColor(
                                tournament,
                                now
                            )}"
                            ><span class="size-1.5 rounded-full bg-current"
                            ></span>{tournamentStatusText(tournament, now)}</span
                        >
                        <span class="text-gray-500 dark:text-gray-400"
                            >{m.tournaments_roster_joined({
                                count: tournament.entrants.length,
                                roster: tournamentRosterText(tournament)
                            })}</span
                        >
                    </div>
                    <div class="flex items-center gap-3">
                        {#if thumbnail}
                            <img
                                src={thumbnail}
                                alt=""
                                loading="lazy"
                                width="64"
                                height="64"
                                class="size-16 shrink-0 rounded-[5px] object-contain"
                            />
                        {/if}
                        <div class="min-w-0">
                            <h2
                                class="font-tournament break-words text-[20px] font-normal leading-5 dark:text-gray-200"
                            >
                                {tournament.name}
                            </h2>
                            <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                                <p
                                    class="font-tournament text-[calc(0.7rem+2px)] leading-[0.8rem] text-gray-600"
                                >
                                    {catalogService.getNameForTitle(tournament.rules.titleId)}
                                </p>
                                <span
                                    title={tournamentTagTitle(tournament)}
                                    class="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[0.6rem] leading-none text-gray-500 dark:bg-gray-700/60 dark:text-gray-400"
                                >
                                    {tournamentTag(tournament)}
                                </span>
                            </div>
                        </div>
                    </div>
                    <p class="mt-2 text-xs leading-4 text-gray-600 dark:text-gray-300">
                        <RichMessage
                            parts={m.tournaments_card_players_per_game.parts({
                                count: tournament.rules.tableSize
                            })}
                            markup={{ strong: emphasis }}
                        />
                        <span class="mx-1 text-gray-400 dark:text-gray-600">·</span>
                        <RichMessage
                            parts={m.tournaments_card_games_each.parts({
                                count: tournament.format.stages[0].gamesPerEntrant
                            })}
                            markup={{ strong: emphasis }}
                        />
                    </p>
                    {#if options.length}
                        <div class="pt-2 flex flex-col text-xs text-gray-400">
                            <Hr class="mt-1 mb-1" />
                            <dl aria-label={m.tournaments_game_options()}>
                                {#each options as option, i (i)}
                                    <div class="flex justify-between gap-3">
                                        <dt>{option.name}</dt>
                                        <dd class="text-right">
                                            {option.value}
                                        </dd>
                                    </div>
                                {/each}
                            </dl>
                            <Hr class="mt-1 mb-1" />
                        </div>
                    {/if}
                    <p class="text-xs leading-4 text-gray-500 {options.length ? 'mt-1' : 'mt-2'}">
                        {tournamentSummaryText(tournament, now)}
                    </p>
                </a>
            {/each}
        </div>
        {#if cursor}<button
                class="mt-5 rounded-full border border-gray-300 px-4 py-2 text-sm dark:border-gray-600"
                disabled={busy}
                onclick={() => refresh(cursor)}>{m.tournaments_next_page()}</button
            >{/if}
    </div>
</main>

{#if isAdmin && creating}
    <Modal
        bind:open={creating}
        size="xs"
        autoclose={false}
        class="w-full"
        outsideclose
        dismissable={false}
        aria-label={m.tournaments_create_tournament()}
    >
        <TournamentForm
            oncancel={() => (creating = false)}
            onsaved={(tournament) => {
                creating = false
                void goto(`/tournaments/${tournament.id}`)
            }}
        />
    </Modal>
{/if}

<style>
    .pending-results {
        opacity: 0;
        animation: show-pending 0s 400ms forwards;
    }

    @keyframes show-pending {
        to {
            opacity: 1;
        }
    }
</style>
