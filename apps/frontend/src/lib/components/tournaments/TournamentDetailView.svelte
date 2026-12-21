<script lang="ts">
    import { listenForCompetitionChanges } from '$lib/services/competitionUpdates'
    import { LatestRequest } from '$lib/utils/latestRequest'
    import { onMount } from 'svelte'
    import {
        ranksByAveragePlace,
        Role,
        tournamentAccountIds,
        tournamentCapacity,
        tournamentEntrantAccount,
        tournamentFillsATable,
        tournamentInPlay,
        type TournamentDetail,
        type TournamentEntrant,
        type TournamentSchedule
    } from '@tabletop/common'
    import {
        KNOCKOUT_ROUND_VIEW_ABOVE,
        knockoutBracketOf,
        knockoutPlayerStatus
    } from '$lib/utils/knockoutView'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import { useTitleDefinition } from '$lib/utils/titleDefinitionLoader.svelte'
    import {
        tournamentLeagueHref,
        tournamentRosterText,
        tournamentTag,
        tournamentTagTitle,
        tournamentRegistrationText,
        tournamentRegistrationOpen,
        tournamentStatusText,
        tournamentStatusColor,
        tournamentAveragePlaceText,
        tournamentScoringText,
        tournamentTiebreakTexts,
        tournamentTiebreakDescriptionText
    } from '$lib/utils/tournamentPresentation'
    import { accountName } from '$lib/utils/accountName'
    import TournamentScheduleView from './TournamentScheduleView.svelte'
    import TournamentBracketView from './TournamentBracketView.svelte'
    import TournamentForm from './TournamentForm.svelte'
    import TournamentResultCorrection from './TournamentResultCorrection.svelte'
    import TournamentReplacePlayer from './TournamentReplacePlayer.svelte'
    import TournamentGameOptions from './TournamentGameOptions.svelte'
    import RichMessage from '../RichMessage.svelte'
    import { m } from '$lib/paraglide/messages'
    import { getLocale } from '$lib/paraglide/runtime'

    let { id }: { id: string } = $props()
    const { api, authorizationService, catalogService, libraryService, notificationService } =
        getAppContext()
    let user = $derived(authorizationService.getSessionUser())
    let isAdmin = $derived(user?.roles.includes(Role.Admin))
    let now = $state(Date.now())
    let detail = $state<TournamentDetail>()
    let tournament = $derived(detail?.tournament)
    let showStandings = $derived(
        tournament?.status === 'inProgress' || tournament?.status === 'finished'
    )
    let standingByUser = $derived(
        new Map((detail?.standings ?? []).map((row) => [row.userId, row]))
    )
    let entrants = $derived(
        detail?.standings?.length
            ? [...(tournament?.entrants ?? [])].sort(
                  (a, b) =>
                      (standingByUser.get(a.userId)?.rank ?? 0) -
                      (standingByUser.get(b.userId)?.rank ?? 0)
              )
            : (tournament?.entrants ?? [])
    )
    let winners = $derived(detail?.standings?.filter((row) => row.champion) ?? [])
    let showTiebreak = $derived(
        detail?.standings?.some((row) => row.tiebreak !== undefined) ?? false
    )
    let tiebreakDescription = $derived(tournamentTiebreakDescriptionText(detail?.standings ?? []))
    let tiebreakTexts = $derived(tournamentTiebreakTexts(detail?.standings ?? []))
    let ranksByPlace = $derived(tournament ? ranksByAveragePlace(tournament.rules) : false)
    let knockout = $derived(tournament?.format.kind === 'knockout')
    // A Knockout's Schedule grows as Matches resolve, so it is read again on every change.
    let knockoutSchedule = $state<TournamentSchedule>()
    const scheduleRequests = new LatestRequest()
    $effect(() => {
        const current = tournament
        if (current?.format.kind !== 'knockout' || !current.stages[0]?.scheduleId) return
        void current.revision
        const latest = scheduleRequests.begin()
        api.getTournamentSchedule(current.id)
            .then((value) => {
                if (latest()) knockoutSchedule = value
            })
            .catch((failure) => {
                if (latest())
                    loadError =
                        failure instanceof Error
                            ? failure.message
                            : m.tournaments_bracket_load_failed()
            })
    })
    let bracket = $derived(
        detail && knockoutSchedule ? knockoutBracketOf(detail, knockoutSchedule) : undefined
    )
    let showKnockedOut = $state(false)
    // A large field lists the players still in, and the top four once the final is played.
    let foldsKnockedOut = $derived(
        !!bracket && (tournament?.entrants.length ?? 0) > KNOCKOUT_ROUND_VIEW_ABOVE
    )
    let listedEntrants = $derived(
        foldsKnockedOut && bracket && !showKnockedOut
            ? entrants.filter((entrant) => {
                  const standing = standingByUser.get(entrant.userId)
                  return (
                      standing &&
                      !standing.withdrawn &&
                      (!knockoutPlayerStatus(bracket, entrant.userId).out || standing.rank <= 4)
                  )
              })
            : entrants
    )
    let pageTitle = $derived(
        m.tournaments_detail_page_title({
            name: tournament?.name ?? m.tournaments_detail_tournament()
        })
    )
    let scheduleFirst = $derived(Boolean(tournament?.stages[0]?.scheduleId))
    let titleInfo = $derived(
        tournament ? catalogService.getEntry(tournament.rules.titleId) : undefined
    )
    const loadedTitle = useTitleDefinition(libraryService, () => tournament?.rules.titleId)
    let title = $derived(loadedTitle.current)
    let joined = $derived(
        !!detail && !!user && tournamentAccountIds(detail.tournament).includes(user.id)
    )
    let registrationOpen = $derived(
        tournament ? tournamentRegistrationOpen(tournament, now) : false
    )
    let full = $derived(
        tournament
            ? tournament.entrants.length >=
                  (tournamentCapacity(tournament.rules.registration) ?? 256)
            : false
    )
    let fillsATable = $derived(tournament ? tournamentFillsATable(tournament) : false)
    let correcting = $state(false)
    let replacing = $state(false)
    let editingDraft = $state(false)
    let loadError = $state('')
    let actionError = $state('')
    let busy = $state(false)
    const requests = new LatestRequest()

    function username(userId: string) {
        return accountName(detail?.usernames ?? {}, userId)
    }
    // The account playing a place: a Substitute's once they have replaced the Entrant.
    function playing(entrant: TournamentEntrant) {
        return standingByUser.get(entrant.userId)?.playedBy ?? tournamentEntrantAccount(entrant)
    }

    async function refresh() {
        const current = requests.begin()
        try {
            const value = await api.getTournament(id)
            if (current()) {
                detail = value
                loadError = ''
            }
        } catch (failure) {
            if (current())
                loadError =
                    failure instanceof Error ? failure.message : m.tournaments_detail_load_failed()
        }
    }
    async function act(
        operation:
            | 'join'
            | 'leave'
            | 'publish'
            | 'cancel'
            | 'lock'
            | 'start'
            | 'pause'
            | 'resume'
            | 'retry'
    ) {
        if (!tournament) return
        busy = true
        actionError = ''
        try {
            if (operation === 'join') await api.joinTournament(tournament.id)
            else await api.actOnTournament(id, operation)
        } catch (failure) {
            actionError =
                failure instanceof Error ? failure.message : m.tournaments_detail_update_failed()
        } finally {
            await refresh()
            busy = false
        }
    }
    function startNow() {
        if (!tournament) return
        const players = tournament.entrants.length
        if (window.confirm(m.tournaments_detail_confirm_start({ count: players })))
            void act('start')
    }
    async function rebuildStandings() {
        if (!tournament) return
        busy = true
        actionError = ''
        try {
            await api.rebuildTournamentStandings(id, tournament.revision)
        } catch (failure) {
            actionError =
                failure instanceof Error ? failure.message : m.tournaments_detail_rebuild_failed()
        } finally {
            await refresh()
            busy = false
        }
    }
    onMount(() => {
        const clock = setInterval(() => {
            now = Date.now()
        }, 1000)
        const unsubscribe = listenForCompetitionChanges(notificationService, refresh, {
            tournament: (tournamentId) => tournamentId === id
        })
        void refresh()
        return () => {
            clearInterval(clock)
            requests.cancel()
            unsubscribe()
        }
    })
</script>

<svelte:head><title>{pageTitle}</title></svelte:head>
<main
    class="mx-auto max-w-6xl px-4 pb-10 pt-4 text-gray-900 dark:text-gray-100 sm:px-6 sm:pt-5"
    aria-busy={!detail && !loadError}
>
    <a
        class="text-xs text-gray-500 transition-colors hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200"
        href={tournament?.league ? tournamentLeagueHref(tournament.league) : '/tournaments'}
        >{tournament?.league ? `← ${tournament.league.leagueName}` : m.tournaments_detail_back()}</a
    >
    {#each [loadError, actionError].filter(Boolean) as message, i (i)}
        <p role="alert" class="mt-3 text-sm text-red-600 dark:text-red-300">{message}</p>
    {/each}
    {#if tournament && detail}
        <header class="mt-4 border-b border-gray-200 pb-4 dark:border-gray-700/60">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <div class="flex w-full min-w-0 items-center gap-3 sm:w-auto sm:flex-1">
                    {#if titleInfo?.thumbnailUrl}
                        <img
                            src={titleInfo.thumbnailUrl}
                            alt=""
                            width="72"
                            height="72"
                            class="size-16 shrink-0 object-contain sm:size-18"
                        />
                    {/if}
                    <div class="min-w-0">
                        <h1
                            class="font-tournament break-words text-2xl font-semibold leading-tight sm:text-3xl"
                        >
                            {#if tournament.league}
                                {@const league = tournament.league}
                                {#snippet leagueLink(text: string)}<a
                                        class="hover:text-blue-700 dark:hover:text-blue-300"
                                        href={tournamentLeagueHref(league)}>{text}</a
                                    >{/snippet}
                                <RichMessage
                                    parts={m.tournaments_detail_league_group_heading.parts({
                                        league: league.leagueName,
                                        season: league.seasonId,
                                        group: league.groupId
                                    })}
                                    markup={{ league: leagueLink }}
                                />{:else}{tournament.name}{/if}
                        </h1>
                        <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <p class="text-xs text-gray-500 dark:text-gray-400">
                                {titleInfo?.metadata.name ?? tournament.rules.titleId}
                            </p>
                            <span
                                title={tournamentTagTitle(tournament)}
                                class="rounded bg-gray-100 px-1.5 py-0.5 text-[0.6rem] leading-none text-gray-500 dark:bg-gray-700/60 dark:text-gray-400"
                                >{tournamentTag(tournament)}</span
                            >
                        </div>
                        <p
                            class="mt-1.5 inline-flex items-center gap-1.5 text-xs {tournamentStatusColor(
                                tournament,
                                now
                            )}"
                        >
                            <span class="size-1.5 rounded-full bg-current" aria-hidden="true"
                            ></span>
                            {tournamentStatusText(tournament, now)}
                        </p>
                    </div>
                </div>
                <div class="flex shrink-0 flex-wrap items-center gap-2">
                    {#if registrationOpen && !joined}
                        <button
                            class="primary-action"
                            disabled={busy || full}
                            onclick={() => act('join')}
                            >{full
                                ? m.tournaments_detail_registration_full()
                                : m.tournaments_detail_join()}</button
                        >
                    {/if}
                    {#if isAdmin && tournament.status === 'draft'}
                        <button
                            class="secondary-action"
                            disabled={busy}
                            onclick={() => (editingDraft = !editingDraft)}
                            >{editingDraft
                                ? m.tournaments_detail_close_editor()
                                : m.tournaments_detail_edit_draft()}</button
                        >
                        <button
                            class="primary-action"
                            disabled={busy || editingDraft}
                            onclick={() => act('publish')}
                            >{m.tournaments_detail_open_registration()}</button
                        >
                    {/if}
                    {#if isAdmin && tournament.status !== 'cancelled'}
                        <details class="relative">
                            <summary class="secondary-action cursor-pointer list-none"
                                >{m.tournaments_detail_manage()}
                                <svg
                                    aria-hidden="true"
                                    class="size-3 shrink-0"
                                    viewBox="0 0 16 16"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.5"
                                    ><path
                                        d="m4 6 4 4 4-4"
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                    ></path></svg
                                ></summary
                            >
                            <div
                                class="absolute right-0 z-10 mt-1 {tournament.schedulingError
                                    ? 'w-64'
                                    : 'w-40'} rounded-md border border-gray-200 bg-white p-1 shadow-lg dark:border-gray-700 dark:bg-gray-800"
                            >
                                {#if tournament.status === 'open'}
                                    <button
                                        class="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-700"
                                        disabled={busy || !fillsATable}
                                        title={fillsATable
                                            ? undefined
                                            : m.tournaments_detail_needs_players({
                                                  count: tournament.rules.tableSize
                                              })}
                                        onclick={startNow}
                                        >{m.tournaments_detail_start_now()}</button
                                    >
                                {/if}
                                {#if tournament.status === 'locked' || tournament.status === 'inProgress'}
                                    <button
                                        class="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-gray-100 dark:hover:bg-gray-700"
                                        disabled={busy}
                                        onclick={() => act(tournament.paused ? 'resume' : 'pause')}
                                    >
                                        {tournament.paused
                                            ? m.tournaments_detail_resume_scheduling()
                                            : m.tournaments_detail_pause_scheduling()}
                                    </button>
                                {/if}
                                {#if tournament.schedulingError}
                                    <p
                                        class="border-b border-gray-200 px-2 py-2 text-xs break-words text-red-600 dark:border-gray-700 dark:text-red-300"
                                    >
                                        {tournament.schedulingError}
                                    </p>
                                    {#if !tournament.paused && (tournament.status === 'locked' || tournament.status === 'inProgress' || (tournament.status === 'open' && !registrationOpen))}
                                        <button
                                            class="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-gray-100 dark:hover:bg-gray-700"
                                            disabled={busy}
                                            onclick={() => act('retry')}
                                            >{m.tournaments_detail_retry_scheduling()}</button
                                        >
                                    {/if}
                                {/if}
                                {#if tournament.stages[0]?.scheduleId && tournamentInPlay(tournament.status)}
                                    <button
                                        class="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-gray-100 dark:hover:bg-gray-700"
                                        disabled={busy}
                                        onclick={() => (replacing = !replacing)}
                                        >{m.tournaments_detail_replace_player()}</button
                                    >
                                {/if}
                                {#if showStandings && !knockout}
                                    <button
                                        class="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-gray-100 dark:hover:bg-gray-700"
                                        disabled={busy}
                                        onclick={() => (correcting = !correcting)}
                                        >{m.tournaments_detail_correct_result()}</button
                                    >
                                    <button
                                        class="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-gray-100 dark:hover:bg-gray-700"
                                        disabled={busy}
                                        onclick={rebuildStandings}
                                        >{m.tournaments_detail_rebuild_standings()}</button
                                    >
                                {/if}
                                {#if !tournament.league && tournament.status !== 'inProgress' && tournament.status !== 'finished'}
                                    <button
                                        class="w-full rounded px-2 py-1.5 text-left text-xs text-red-600 hover:bg-red-50 disabled:opacity-50 dark:text-red-300 dark:hover:bg-red-950/30"
                                        disabled={busy}
                                        onclick={() => act('cancel')}
                                        >{m.tournaments_detail_cancel_tournament()}</button
                                    >
                                {/if}
                            </div>
                        </details>
                    {/if}
                </div>
            </div>
            {#if tournament.description}<p
                    class="mt-3 max-w-3xl whitespace-pre-wrap text-sm leading-relaxed text-gray-600 dark:text-gray-400"
                >
                    {tournament.description}
                </p>{/if}
            {#if tournament.status === 'finished'}
                <p
                    class="mt-3 font-tournament text-xl font-semibold text-gray-600 dark:text-gray-300"
                >
                    <span class="mr-3"
                        >{m.tournaments_detail_winners({ count: winners.length })}</span
                    >
                    {#each winners as winner, index (winner.userId)}
                        {#if index > 0},
                        {/if}<span
                            class={winner.userId === user?.id
                                ? 'text-orange-700 dark:text-orange-300'
                                : 'text-blue-700 dark:text-blue-300'}
                            >{username(winner.userId)}</span
                        >
                    {/each}
                </p>
            {/if}
            <p class="mt-3 text-xs text-gray-500">
                {#if tournament.paused}
                    {m.tournaments_detail_paused_note()}
                {:else if tournament.schedulingError}
                    {m.tournaments_detail_scheduling_error_note()}
                {:else if tournament.status === 'open' || tournament.status === 'draft'}
                    {tournamentRegistrationText(tournament, now)}
                {:else if tournament.status === 'locked'}
                    {detail.tournament.stages[0]?.scheduleId
                        ? m.tournaments_detail_schedule_ready()
                        : m.tournaments_detail_awaiting_schedule()}
                {/if}
            </p>
        </header>
        {#if isAdmin && replacing && tournamentInPlay(tournament.status)}
            <TournamentReplacePlayer
                {detail}
                onchanged={() => {
                    replacing = false
                    void refresh()
                }}
            />
        {/if}
        {#if isAdmin && correcting && showStandings && !knockout}
            <TournamentResultCorrection {detail} onchanged={() => void refresh()} />
        {/if}
        {#if isAdmin && tournament.status === 'draft' && editingDraft}
            <section
                aria-label={m.tournaments_detail_edit_draft_label()}
                class="mt-4 max-w-2xl rounded-md border border-gray-200 p-4 dark:border-gray-700"
            >
                {#key tournament.revision}
                    <TournamentForm
                        {tournament}
                        disabled={busy}
                        oncancel={() => (editingDraft = false)}
                        onsaved={() => {
                            editingDraft = false
                            void refresh()
                        }}
                    />
                {/key}
            </section>
        {/if}
        {#snippet scheduleSection(detail: TournamentDetail)}
            {#if knockout && detail.tournament.stages[0]}
                <div
                    class={scheduleFirst
                        ? 'mt-5'
                        : 'mt-6 border-t border-gray-200 pt-4 dark:border-gray-700/60'}
                >
                    <TournamentBracketView {detail} {bracket} />
                </div>
            {:else if detail.tournament.stages[0] && (isAdmin || detail.tournament.stages[0].scheduleId)}
                <div
                    class={scheduleFirst
                        ? 'mt-5'
                        : 'mt-6 border-t border-gray-200 pt-4 dark:border-gray-700/60'}
                >
                    {#key detail.tournament.stages[0].scheduleId}
                        <TournamentScheduleView {detail} {isAdmin} onsaved={() => void refresh()} />
                    {/key}
                </div>
            {/if}
        {/snippet}
        {#if scheduleFirst}
            {@render scheduleSection(detail)}
            <hr class="mt-5 border-gray-200 dark:border-gray-700/60" />
        {/if}
        <div class="mt-5 grid items-start gap-7 md:grid-cols-[minmax(0,1fr)_18rem] md:gap-10">
            <section aria-labelledby="entrants-heading" class="min-w-0">
                <div class="mb-2 flex items-baseline justify-between gap-3">
                    <h2 id="entrants-heading" class="font-tournament text-lg font-semibold">
                        {m.tournaments_detail_players()}
                        <span class="ml-1 text-gray-500">{tournamentRosterText(tournament)}</span>
                    </h2>
                    {#if tournament.status === 'open' && !detail.tournament.entrants.length}<span
                            class="text-xs text-gray-500">{m.tournaments_detail_be_first()}</span
                        >{/if}
                </div>
                {#if detail.tournament.entrants.length}
                    <table class="w-full table-fixed text-left text-sm">
                        <thead
                            class="border-b border-gray-200 text-xs text-gray-500 dark:border-gray-700/60 dark:text-gray-400"
                        >
                            <tr>
                                <th class="pb-2 font-normal">{m.tournaments_detail_name()}</th>
                                {#if showStandings && knockout}
                                    <th class="w-40 pb-2 text-right font-normal"
                                        >{m.tournaments_detail_status()}</th
                                    >
                                {:else if showStandings}
                                    <th class="w-16 pb-2 text-right font-normal"
                                        >{m.tournaments_wins()}</th
                                    >
                                    {#if ranksByPlace}
                                        <th
                                            class="w-20 pb-2 text-right font-normal"
                                            title={m.tournaments_placement_scoring()}
                                            >{m.tournaments_detail_avg_place()}</th
                                        >
                                    {:else}
                                        <th class="w-20 pb-2 text-right font-normal"
                                            >{m.tournaments_detail_score()}</th
                                        >
                                    {/if}
                                    {#if showTiebreak}
                                        <th
                                            class="w-24 pb-2 text-right font-normal"
                                            title={tiebreakDescription}
                                            >{m.tournaments_detail_tiebreak()}</th
                                        >
                                    {/if}
                                {:else if joined && registrationOpen}
                                    <th class="w-16 pb-2"
                                        ><span class="sr-only">{m.tournaments_detail_action()}</span
                                        ></th
                                    >
                                {/if}
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-gray-200/60 dark:divide-gray-700/40">
                            {#each listedEntrants as entrant (entrant.userId)}
                                {@const standing = standingByUser.get(entrant.userId)}
                                {@const account = playing(entrant)}
                                <tr
                                    class={standing?.withdrawn
                                        ? 'text-gray-400 dark:text-gray-500'
                                        : ''}
                                >
                                    <td class="py-2.5 pr-3">
                                        <div class="flex min-w-0 items-center gap-2">
                                            {#if standing}<span
                                                    class="w-4 shrink-0 text-xs tabular-nums text-gray-500"
                                                    >{standing.withdrawn
                                                        ? '–'
                                                        : standing.rank}</span
                                                >{/if}
                                            <span
                                                class="truncate {account === user?.id
                                                    ? 'text-orange-700 dark:text-orange-300'
                                                    : ''}"
                                                title={username(account)}
                                            >
                                                {username(account)}
                                            </span>
                                            {#if account !== entrant.userId}<span
                                                    class="shrink-0 truncate text-xs text-gray-500"
                                                    title={m.tournaments_detail_substitute_for_title(
                                                        {
                                                            name: username(entrant.userId)
                                                        }
                                                    )}
                                                    >{m.tournaments_detail_substitute_for({
                                                        name: username(entrant.userId)
                                                    })}</span
                                                >{/if}
                                            {#if standing?.withdrawn}<span
                                                    class="shrink-0 rounded border border-gray-300 px-1 text-[10px] dark:border-gray-600"
                                                    >{m.tournaments_detail_withdrawn()}</span
                                                >{/if}
                                            {#if winners.some((winner) => winner.userId === entrant.userId)}<span
                                                    class="shrink-0 text-amber-600 dark:text-amber-400"
                                                    aria-label={m.tournaments_detail_tournament_winner()}
                                                    title={m.tournaments_detail_tournament_winner()}
                                                    >★</span
                                                >{/if}
                                        </div>
                                        {#if standing && !standing.withdrawn}<p
                                                class="mt-1 text-[11px] text-gray-500"
                                            >
                                                {#if knockout}
                                                    {m.tournaments_detail_knockout_record({
                                                        score: standing.score.toLocaleString(
                                                            getLocale(),
                                                            { maximumFractionDigits: 1 }
                                                        ),
                                                        completed: standing.completed,
                                                        active: standing.active
                                                    })}
                                                {:else}
                                                    {m.tournaments_detail_game_counts({
                                                        completed: standing.completed,
                                                        active: standing.active,
                                                        waiting:
                                                            standing.remaining - standing.active
                                                    })}
                                                {/if}
                                            </p>{/if}
                                    </td>
                                    {#if showStandings && knockout}
                                        {@const status =
                                            bracket && !standing?.withdrawn
                                                ? knockoutPlayerStatus(bracket, entrant.userId)
                                                : undefined}
                                        <td
                                            class="py-2.5 text-right text-xs {status && !status.out
                                                ? ''
                                                : 'text-gray-400'}"
                                            aria-label={m.tournaments_detail_status()}
                                            >{status?.text ?? '—'}</td
                                        >
                                    {:else if showStandings}
                                        <td
                                            class="py-2.5 text-right tabular-nums text-gray-400"
                                            aria-label={m.tournaments_wins()}
                                            >{standing?.wins ?? '—'}</td
                                        >
                                        {#if ranksByPlace}
                                            <td
                                                class="py-2.5 text-right tabular-nums text-gray-400"
                                                aria-label={m.tournaments_average_place()}
                                                >{standing
                                                    ? tournamentAveragePlaceText(standing)
                                                    : '—'}</td
                                            >
                                        {:else}
                                            <td
                                                class="py-2.5 text-right tabular-nums text-gray-400"
                                                aria-label={m.tournaments_detail_score()}
                                                >{standing?.score.toLocaleString(getLocale(), {
                                                    maximumFractionDigits: 3
                                                }) ?? '—'}</td
                                            >
                                        {/if}
                                        {#if showTiebreak}
                                            <td
                                                class="py-2.5 text-right tabular-nums text-gray-400"
                                                aria-label={m.tournaments_detail_tiebreak()}
                                                >{(standing &&
                                                    tiebreakTexts.get(standing.userId)) ??
                                                    '—'}</td
                                            >
                                        {/if}
                                    {:else if joined && registrationOpen}
                                        <td class="py-2.5 text-right">
                                            {#if entrant.userId === user?.id}
                                                <button
                                                    class="leave-action shrink-0"
                                                    disabled={busy}
                                                    onclick={() => act('leave')}
                                                    >{m.tournaments_detail_leave()}</button
                                                >
                                            {/if}
                                        </td>
                                    {/if}
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                    {#if foldsKnockedOut && (showKnockedOut || listedEntrants.length < entrants.length)}
                        <button
                            class="mt-2 text-xs text-gray-500 hover:text-gray-300"
                            onclick={() => (showKnockedOut = !showKnockedOut)}
                            >{showKnockedOut
                                ? m.tournaments_detail_show_still_in()
                                : m.tournaments_detail_show_knocked_out({
                                      count: entrants.length - listedEntrants.length
                                  })}</button
                        >
                    {/if}
                {:else}
                    <p
                        class="rounded-md bg-gray-50 px-3 py-5 text-xs text-gray-500 dark:bg-gray-800"
                    >
                        {m.tournaments_detail_no_players()}
                    </p>
                {/if}
            </section>
            <aside
                class="space-y-4 border-t border-gray-200 pt-4 dark:border-gray-700/60 md:border-t-0 md:border-l md:pl-6 md:pt-0"
            >
                <section aria-labelledby="format-heading">
                    <h2 id="format-heading" class="mb-3 font-tournament text-lg font-semibold">
                        {m.tournaments_detail_info()}
                    </h2>
                    <dl class="space-y-1.5 text-xs">
                        <div class="flex justify-between gap-3">
                            <dt class="text-gray-500 dark:text-gray-400">
                                {m.tournaments_players_per_game()}
                            </dt>
                            <dd>{tournament.rules.tableSize}</dd>
                        </div>
                        {#if knockout}
                            <div class="flex justify-between gap-3">
                                <dt class="text-gray-500 dark:text-gray-400">
                                    {m.tournaments_format()}
                                </dt>
                                <dd>{m.tournaments_format_knockout()}</dd>
                            </div>
                            <div class="flex justify-between gap-3">
                                <dt class="text-gray-500 dark:text-gray-400">
                                    {m.tournaments_detail_games_per_match()}
                                </dt>
                                <dd>{m.tournaments_detail_games_per_match_value()}</dd>
                            </div>
                        {:else}
                            <div class="flex justify-between gap-3">
                                <dt class="text-gray-500 dark:text-gray-400">
                                    {m.tournaments_total_games_per_player()}
                                </dt>
                                <dd>{tournament.format.stages[0].gamesPerEntrant}</dd>
                            </div>
                            <div class="flex justify-between gap-3">
                                <dt class="text-gray-500 dark:text-gray-400">
                                    {m.tournaments_detail_simultaneous_games()}
                                </dt>
                                <dd>{tournament.rules.concurrency}</dd>
                            </div>
                        {/if}
                        {#if tournament.format.kind === 'multiStage'}<div
                                class="flex justify-between gap-3"
                            >
                                <dt class="text-gray-500 dark:text-gray-400">
                                    {m.tournaments_detail_stages()}
                                </dt>
                                <dd>{tournament.format.stages.length}</dd>
                            </div>{/if}
                    </dl>
                </section>
                <TournamentGameOptions
                    config={tournament.rules.gameConfig}
                    configurator={title?.info.configurator}
                />
                {#if tournament.format.kind === 'knockout'}
                    <TournamentGameOptions
                        heading={m.tournaments_detail_decider_options()}
                        seated={false}
                        config={tournament.format.deciderGameConfig}
                        configurator={title?.info.configurator}
                    />
                {/if}
                <section
                    class="border-t border-gray-200 pt-3 dark:border-gray-700/60"
                    aria-labelledby="scoring-heading"
                >
                    <h2 id="scoring-heading" class="mb-1 text-sm font-medium">
                        {m.tournaments_detail_scoring()}
                    </h2>
                    <p class="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
                        {tournamentScoringText(tournament.rules, tournament.format)}
                    </p>
                </section>
            </aside>
        </div>
        {#if tournament.stages[0]?.corrections?.length}
            <details class="mt-5 text-xs text-gray-500">
                <summary class="cursor-pointer"
                    >{m.tournaments_detail_result_corrections({
                        count: tournament.stages[0].corrections.length
                    })}</summary
                >
                <ul class="mt-2 space-y-2">
                    {#each tournament.stages[0].corrections as correction, i (i)}
                        <li>
                            {m.tournaments_detail_correction({
                                table: correction.tableId,
                                winners: new Intl.ListFormat(getLocale(), { type: 'unit' }).format(
                                    correction.winningUserIds.map(
                                        (id) => detail?.usernames[id] ?? id
                                    )
                                ),
                                reason: correction.reason
                            })}<br />
                            {detail.usernames[correction.administratorId] ??
                                correction.administratorId} · {new Date(
                                correction.createdAt
                            ).toLocaleString(getLocale())}
                        </li>
                    {/each}
                </ul>
            </details>
        {/if}
        {#if !scheduleFirst}{@render scheduleSection(detail)}{/if}
    {/if}
</main>

<style>
    .primary-action,
    .secondary-action,
    .leave-action {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.375rem;
        border-radius: 0.375rem;
        padding: 0.375rem 0.625rem;
        font-size: 0.75rem;
        line-height: 1rem;
        white-space: nowrap;
    }
    .primary-action {
        background: var(--color-blue-600);
        color: white;
    }
    .primary-action:hover {
        background: var(--color-blue-500);
    }
    .secondary-action {
        border: 1px solid var(--color-gray-500);
        color: inherit;
    }
    .secondary-action:hover {
        border-color: var(--color-gray-400);
    }
    .leave-action {
        border: 1px solid var(--color-red-500);
        color: var(--color-red-500);
    }
    .leave-action:hover {
        background: var(--color-red-500);
        color: white;
    }
    .primary-action:focus-visible,
    .secondary-action:focus-visible,
    .leave-action:focus-visible {
        outline: 2px solid var(--color-blue-400);
        outline-offset: 2px;
    }
    button:disabled {
        opacity: 0.5;
        cursor: default;
    }
</style>
