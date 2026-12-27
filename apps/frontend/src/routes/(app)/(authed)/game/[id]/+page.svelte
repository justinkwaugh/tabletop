<script lang="ts">
    import { onDestroy } from 'svelte'
    import { getAppContext } from '@tabletop/frontend-components'
    import HostedGame from '$lib/components/HostedGame.svelte'
    import TurnTabIndicator from '$lib/components/TurnTabIndicator.svelte'
    import type { PageData } from './$types'

    let { data }: { data: PageData } = $props()
    const { chatService } = getAppContext()

    // The next game's session claims the chat while its page loads, before this page swaps tables.
    onDestroy(() => chatService.clear())
</script>

{#key data.gameSession}
    <TurnTabIndicator gameId={data.game.id} gameName={data.game.name} />
    <HostedGame gameSession={data.gameSession} />
{/key}
