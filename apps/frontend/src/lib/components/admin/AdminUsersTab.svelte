<script lang="ts">
    import { LatestRequest } from '$lib/utils/latestRequest'
    import {
        ADMIN_ASSIGNABLE_ROLES,
        Role,
        UserStatus,
        type Game,
        type User
    } from '@tabletop/common'
    import { compareFollowedGames } from '$lib/utils/dashboardGames'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import AdminUserBan from './AdminUserBan.svelte'
    import AdminUserDelete from './AdminUserDelete.svelte'
    import AdminUserEmail from './AdminUserEmail.svelte'
    import AdminUserGames from './AdminUserGames.svelte'
    import AdminUserLinkedAccounts from './AdminUserLinkedAccounts.svelte'
    import AdminUserNotifications from './AdminUserNotifications.svelte'
    import AdminUserRoles from './AdminUserRoles.svelte'
    import AdminUserUsername from './AdminUserUsername.svelte'
    import AdminTimeDifferenceNotice from './AdminTimeDifferenceNotice.svelte'

    const { api } = getAppContext()
    const roleLabels: Record<Role, string> = {
        [Role.User]: 'User',
        [Role.Admin]: 'Admin',
        [Role.Developer]: 'Developer',
        [Role.BetaTester]: 'Beta tester',
        [Role.AlphaTester]: 'Alpha tester'
    }
    const statusLabels: Record<UserStatus, string> = {
        [UserStatus.Active]: 'active',
        [UserStatus.Incomplete]: 'incomplete',
        [UserStatus.Inactive]: 'banned',
        [UserStatus.Deleted]: 'deleted'
    }

    let {
        query: searchedQuery,
        userId,
        onsearch,
        onselect
    }: {
        query: string
        userId: string
        onsearch: (query: string) => void
        onselect: (userId: string) => void
    } = $props()

    let query = $derived(searchedQuery)
    let users = $state<User[]>([])
    const selected = $derived(users.find((user) => user.id === userId))
    let busy = $state(false)
    let searched = $state(false)
    let error = $state('')
    const requests = new LatestRequest()

    const selectedId = $derived(selected?.id)
    let games = $state<Game[]>([])
    let gamesBusy = $state(false)
    let gamesError = $state('')
    const gameRequests = new LatestRequest()

    $effect(() => {
        void load(searchedQuery)
    })

    $effect(() => {
        if (selectedId) void loadGames(selectedId)
    })

    async function loadGames(selectedUserId: string) {
        const current = gameRequests.begin()
        games = []
        gamesError = ''
        gamesBusy = true
        try {
            const results = await api.getUserGamesAsAdministrator(selectedUserId)
            if (current()) games = results.toSorted(compareFollowedGames)
        } catch (failure) {
            if (current())
                gamesError = failure instanceof Error ? failure.message : 'Could not load games'
        } finally {
            if (current()) gamesBusy = false
        }
    }

    function search(event: SubmitEvent) {
        event.preventDefault()
        const next = query.trim()
        if (next === searchedQuery) void load(next)
        else onsearch(next)
    }

    async function load(searchQuery: string) {
        const current = requests.begin()
        error = ''
        const searching = searchQuery !== ''
        busy = searching
        if (!searching) {
            users = []
            searched = false
            return
        }
        try {
            const results = await api.searchUsers(searchQuery)
            if (!current()) return
            users = results
            searched = true
        } catch (failure) {
            if (current())
                error = failure instanceof Error ? failure.message : 'Could not search users'
        } finally {
            if (current()) busy = false
        }
    }

    function replaceUser(updated: User) {
        users = users.map((user) => (user.id === updated.id ? updated : user))
    }
</script>

<form class="flex flex-wrap items-end gap-3" onsubmit={search}>
    <label class="flex grow flex-col gap-1 text-sm sm:max-w-md">
        <span class="text-gray-600 dark:text-gray-300">Username or email</span>
        <input
            type="search"
            name="query"
            bind:value={query}
            autocomplete="off"
            class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
        />
    </label>
    <button
        type="submit"
        disabled={busy || !query.trim()}
        class="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
        >Search</button
    >
</form>
{#if error}<p role="alert" class="mt-4 text-sm text-red-600 dark:text-red-300">{error}</p>{/if}
<div class="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div aria-busy={busy}>
        {#if searched && !users.length && !busy}
            <p class="text-sm text-gray-500 dark:text-gray-400">No users match that search.</p>
        {/if}
        {#if users.length}
            <ul
                class="divide-y divide-gray-200 rounded-xl border border-gray-200 dark:divide-gray-700/60 dark:border-gray-700/60"
            >
                {#each users as user (user.id)}
                    <li>
                        <button
                            type="button"
                            aria-pressed={selected?.id === user.id}
                            onclick={() => onselect(user.id)}
                            class="flex w-full flex-col gap-0.5 px-4 py-3 text-left hover:bg-gray-50 aria-pressed:bg-blue-50 dark:hover:bg-gray-800/60 dark:aria-pressed:bg-blue-900/30"
                        >
                            <span class="font-medium">{user.username ?? user.id}</span>
                            <span class="text-xs text-gray-500 dark:text-gray-400">
                                {user.email ?? 'No email'} · {statusLabels[user.status]} ·
                                {user.roles.map((role) => roleLabels[role]).join(', ')}
                            </span>
                        </button>
                    </li>
                {/each}
            </ul>
        {/if}
    </div>
    {#if selected}
        <div class="flex flex-col gap-5">
            {#if selected.status !== UserStatus.Deleted}
                <AdminUserUsername user={selected} onsaved={replaceUser} />
                <AdminUserRoles
                    user={selected}
                    assignableRoles={ADMIN_ASSIGNABLE_ROLES}
                    {roleLabels}
                    onsaved={replaceUser}
                />
                <AdminUserLinkedAccounts user={selected} />
                <AdminUserNotifications user={selected} />
                {#key selected.id}<AdminUserEmail user={selected} {games} />{/key}
                <AdminUserBan user={selected} onsaved={replaceUser} />
            {/if}
            <AdminUserDelete user={selected} onsaved={replaceUser} />
        </div>
    {/if}
</div>
{#if selected}
    <div class="mt-5">
        <AdminUserGames user={selected} {games} busy={gamesBusy} error={gamesError} />
    </div>
{/if}

<AdminTimeDifferenceNotice />
