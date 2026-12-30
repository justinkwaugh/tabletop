<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionPanel from './ActionPanel.svelte'

    /** docs/game-ui-layout.md, Action area views. */
    const gameSession = getGameSession()
</script>

{#if !gameSession.isViewingHistory}
    <ActionPanel />
{/if}
