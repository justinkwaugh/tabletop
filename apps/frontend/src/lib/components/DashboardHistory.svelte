<script lang="ts">
    import { m } from '$lib/paraglide/messages'
    import { onMount } from 'svelte'
    import { GameCategory, type Game } from '@tabletop/common'
    import { changesFinishedGames, listenForGameListChanges } from '$lib/services/gameListUpdates'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import DashboardGameList from './DashboardGameList.svelte'
    import { historyGames } from '$lib/utils/historyGames'

    const { api, gameService, notificationService, unreadChats } = getAppContext()
    let games = $state<Game[]>([])
    let cursor: string | undefined
    let exhausted = $state(false)
    let busy = $state(false)
    let failed = $state(false)
    let visibleLimit = $state(20)
    let disposed = false
    let refreshPending = false
    const finished = $derived(
        historyGames(
            games.filter((game) => game.category !== GameCategory.Exploration),
            gameService.finishedLocalGames,
            { allPagesLoaded: exhausted }
        )
    )
    const unreadFinished = $derived(unreadChats.finishedGames)
    const unreadIds = $derived(new Set(unreadFinished.map((game) => game.id)))
    const remainingFinished = $derived(finished.filter((game) => !unreadIds.has(game.id)))
    const visible = $derived(remainingFinished.slice(0, visibleLimit))
    const totalShownCount = $derived(unreadFinished.length + remainingFinished.length)

    async function loadGames() {
        if (busy) return
        busy = true
        failed = false
        try {
            while (!disposed && !exhausted && remainingFinished.length < visibleLimit) {
                const page = await api.getMyGameHistory(cursor)
                if (disposed) return
                const known = new Set(games.map((game) => game.id))
                games = [...games, ...page.games.filter((game) => !known.has(game.id))]
                cursor = page.nextCursor
                exhausted = cursor === undefined
            }
        } catch {
            if (!disposed) failed = true
        } finally {
            if (!disposed) {
                busy = false
                if (refreshPending) void refresh()
            }
        }
    }
    function loadMore() {
        visibleLimit += 20
        void loadGames()
    }
    function removeGame(game: Game) {
        games = games.filter((item) => item.id !== game.id)
        void loadGames()
    }
    async function refresh() {
        if (busy) {
            refreshPending = true
            return
        }
        refreshPending = false
        games = []
        cursor = undefined
        exhausted = false
        await loadGames()
    }
    onMount(() => {
        const stopListening = listenForGameListChanges(
            notificationService,
            (change) =>
                changesFinishedGames(change) ||
                ('game' in change && games.some((item) => item.id === change.game.id)),
            refresh
        )
        void loadGames()
        return () => {
            disposed = true
            stopListening()
        }
    })
</script>

<div class="history-panel">
    <div class="history-results" aria-busy={busy}>
        {#if unreadFinished.length}
            <section class="unread-section" aria-labelledby="history-unread-chat-heading">
                <h2 id="history-unread-chat-heading" class="section-heading">
                    <span class="unread-dot" aria-hidden="true"></span>
                    {m.dashboard_history_unread_chat()}
                </h2>
                <DashboardGameList games={unreadFinished} ondelete={removeGame} />
            </section>
            {#if visible.length || busy || failed}
                <div class="section-divider" aria-hidden="true">
                    <span>{m.dashboard_history_completed_games()}</span>
                </div>
            {/if}
        {/if}
        {#if visible.length}<DashboardGameList games={visible} ondelete={removeGame} />{/if}
        {#if failed}
            <p class="message" role="alert">
                {m.dashboard_history_load_failed()}
                <button onclick={loadGames}>{m.try_again()}</button>
            </p>
        {:else if busy}
            <p class="message" role="status">{m.dashboard_history_loading()}</p>
        {:else if !visible.length && !unreadFinished.length}
            <p class="message">{m.dashboard_history_empty()}</p>
        {/if}
        {#if !failed && !busy && (!exhausted || remainingFinished.length > visibleLimit)}
            <button class="load-more" onclick={loadMore}>{m.dashboard_history_load_more()}</button>
        {/if}
        {#if exhausted && totalShownCount > 0 && remainingFinished.length <= visibleLimit}
            <p class="end">
                {m.dashboard_history_all_shown({ count: totalShownCount })}
            </p>
        {/if}
    </div>
</div>

<style>
    .history-panel {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }
    .history-results {
        /* Contains sr-only text, which would otherwise extend the page past this scroller. */
        position: relative;
        flex: 1;
        overflow-y: auto;
        min-height: 0;
        padding: 2px 4px 48px;
        margin: -2px -4px 0;
    }
    .unread-section {
        margin-bottom: 8px;
    }
    .section-heading {
        display: flex;
        align-items: center;
        gap: 7px;
        margin-bottom: 10px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--color-red-400);
    }
    .section-divider {
        display: flex;
        align-items: center;
        gap: 12px;
        margin: 18px 0 14px;
        font-size: 11px;
        font-weight: 500;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: var(--color-gray-500);
    }
    .section-divider::before,
    .section-divider::after {
        content: '';
        flex: 1;
        height: 1px;
        background: var(--color-gray-800);
    }
    .message {
        padding: 28px;
        border: 1px solid var(--color-gray-800);
        border-radius: 12px;
        color: var(--color-gray-400);
        font-size: 14px;
    }
    .message button,
    .load-more {
        color: var(--color-blue-300);
    }
    .load-more {
        display: block;
        margin: 28px auto 0;
        padding: 10px 20px;
        border: 1px solid var(--color-gray-700);
        border-radius: 8px;
    }
    .end {
        text-align: center;
        color: var(--color-gray-500);
        font-size: 13px;
        padding-top: 28px;
    }
</style>
