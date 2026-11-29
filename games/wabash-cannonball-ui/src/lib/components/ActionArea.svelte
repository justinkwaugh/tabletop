<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPanel from './ActionPanel.svelte'
    import WaitingView from './WaitingView.svelte'

    const gameSession = getGameSession()

    const acting = $derived(gameSession.choosingDecision || gameSession.expanding)
</script>

{#if acting}
    <ActionPanel />
{:else}
    <WaitingView />
{/if}
