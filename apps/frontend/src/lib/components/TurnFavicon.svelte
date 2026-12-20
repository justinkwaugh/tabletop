<script lang="ts">
    import { page } from '$app/state'
    import { getAppContext } from '$lib/stores/appContext.svelte'
    import { anyGameAwaitsUser } from '$lib/utils/dashboardGames'
    import { restoreDefaultFavicon, showTurnFavicon } from '$lib/utils/favicon'

    // The one owner of the tab icon: a game page shows whether that game waits on the user,
    // every other page whether any game does.
    const GAME_ROUTE = '/(app)/(authed)/game/[id]'

    const { gameService, authorizationService } = getAppContext()

    const gameId = $derived(page.route.id === GAME_ROUTE ? page.params.id : undefined)
    const awaited = $derived(
        gameId !== undefined
            ? gameService.awaitedFromSessionUser(gameId) !== undefined
            : anyGameAwaitsUser(gameService.activeGames, authorizationService.getSessionUser()?.id)
    )

    $effect(() => {
        if (!awaited) {
            return
        }
        showTurnFavicon()
        return restoreDefaultFavicon
    })
</script>
