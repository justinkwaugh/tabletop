<script lang="ts">
    import { GameStatus, type Game, type User } from '@tabletop/common'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import { getLocale } from '$lib/paraglide/runtime'
    import { adminGameSeatNote, adminGameSeatsLabel } from '$lib/utils/adminUserGames'
    import { lastGameActivity } from '$lib/utils/dashboardGames'

    let { user, games, busy, error }: { user: User; games: Game[]; busy: boolean; error: string } =
        $props()

    const { libraryService } = getAppContext()

    const statusLabels: Record<GameStatus, string> = {
        [GameStatus.WaitingForPlayers]: 'waiting for players',
        [GameStatus.WaitingToStart]: 'waiting to start',
        [GameStatus.Started]: 'in play',
        [GameStatus.Finished]: 'finished',
        [GameStatus.Deleted]: 'deleted',
        [GameStatus.Archived]: 'archived'
    }

    const activeCount = $derived(games.filter((game) => game.status !== GameStatus.Finished).length)

    function activityDate(game: Game): string {
        return lastGameActivity(game).toLocaleDateString(getLocale(), {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        })
    }
</script>

<section
    class="rounded-xl border border-gray-200 p-4 dark:border-gray-700/60"
    aria-label={`Games for ${user.username ?? user.id}`}
    aria-busy={busy}
>
    <h3 class="text-sm font-medium">
        Games
        {#if !busy && !error}
            <span class="font-normal text-gray-500 dark:text-gray-400"
                >· {activeCount} active, {games.length - activeCount} finished</span
            >
        {/if}
    </h3>
    {#if error}
        <p role="alert" class="mt-3 text-sm text-red-600 dark:text-red-300">{error}</p>
    {:else if busy}
        <p class="mt-3 text-sm text-gray-500 dark:text-gray-400">Loading…</p>
    {:else if !games.length}
        <p class="mt-3 text-sm text-gray-500 dark:text-gray-400">Not in any games.</p>
    {:else}
        <ul class="mt-3 grid gap-x-6 gap-y-2 text-sm md:grid-cols-2">
            {#each games as game (game.id)}
                {@const note = adminGameSeatNote(game, user.id)}
                <li class="min-w-0">
                    <a
                        href={`/game/${game.id}`}
                        class="block truncate font-medium text-blue-700 hover:underline dark:text-blue-400"
                        >{game.name}</a
                    >
                    <span class="block truncate text-xs text-gray-500 dark:text-gray-400">
                        {libraryService.getNameForTitle(game.typeId)} · {statusLabels[
                            game.status
                        ]}{note ? ` · ${note}` : ''}
                        · {adminGameSeatsLabel(game)}{game.hotseat ? ' · hotseat' : ''} ·
                        {activityDate(game)}
                    </span>
                </li>
            {/each}
        </ul>
    {/if}
</section>
