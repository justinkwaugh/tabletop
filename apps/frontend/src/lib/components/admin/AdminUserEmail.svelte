<script lang="ts">
    import {
        ADMINISTRATOR_MESSAGE_MAX_LENGTH,
        GameStatus,
        type Game,
        type User
    } from '@tabletop/common'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import { isUsersNonHotseatTurn } from '$lib/utils/dashboardGames'
    import { AdminSubmission } from './adminSubmission.svelte'

    let { user, games }: { user: User; games: Game[] } = $props()

    const { api } = getAppContext()
    const submission = new AdminSubmission('Could not send the email')

    let inPlay = $derived(games.filter((game) => game.status === GameStatus.Started))
    let gameId = $derived(inPlay.find((game) => isUsersNonHotseatTurn(game, user.id))?.id ?? '')
    let message = $state('')
    let sentTo = $state('')

    function send(event: SubmitEvent) {
        event.preventDefault()
        const name = user.username ?? user.id
        void submission.run(async () => {
            await api.emailUserAsAdministrator(user.id, message.trim(), gameId || undefined)
            message = ''
            sentTo = name
        })
    }
</script>

<form
    onsubmit={send}
    class="rounded-xl border border-gray-200 p-4 dark:border-gray-700/60"
    aria-label={`Email ${user.username ?? user.id}`}
>
    {#if !user.email}
        <p class="text-sm text-gray-500 dark:text-gray-400">This account has no email address.</p>
    {:else}
        <label class="flex flex-col gap-1 text-sm">
            <span class="text-gray-600 dark:text-gray-300">Email a message</span>
            <textarea
                rows="5"
                bind:value={message}
                oninput={() => (sentTo = '')}
                maxlength={ADMINISTRATOR_MESSAGE_MAX_LENGTH}
                class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            ></textarea>
        </label>
        <label class="mt-3 flex flex-col gap-1 text-sm">
            <span class="text-gray-600 dark:text-gray-300">About</span>
            <select
                bind:value={gameId}
                class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            >
                <option value="">No game</option>
                {#each inPlay as game (game.id)}
                    <option value={game.id}
                        >{game.name}{isUsersNonHotseatTurn(game, user.id)
                            ? ' (their turn)'
                            : ''}</option
                    >
                {/each}
            </select>
        </label>
        <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
            Sent from Board Together to {user.email}, even if they turned off game emails. A game
            adds a link to it. The email only says it is from an administrator, so sign it yourself.
        </p>
        {#if submission.error}<p role="alert" class="mt-3 text-sm text-red-600 dark:text-red-300">
                {submission.error}
            </p>{/if}
        {#if sentTo}<p role="status" class="mt-3 text-sm text-green-700 dark:text-green-300">
                Sent to {sentTo}.
            </p>{/if}
        <button
            type="submit"
            disabled={submission.saving || !message.trim()}
            class="mt-4 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
            >Send email</button
        >
    {/if}
</form>
